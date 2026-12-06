BEGIN;
DO $precondition$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
   WHERE p.oid=to_regprocedure('public.p6one_hr_record_contract_amendment(uuid,uuid,uuid,timestamptz,uuid,date,numeric,jsonb,uuid,uuid)')
    AND r.rolname='postgres' AND NOT p.prosecdef AND md5(p.prosrc)='c0130fbf49c163dfb24ebc093da980d5')
 OR to_regprocedure('p6one_hr_amendment_evidence_private.approved(uuid,uuid,uuid,date,numeric,jsonb,uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_hr_amendment_ged_private.authorized_run()') IS NULL
 THEN RAISE EXCEPTION 'RH_AMENDMENT_COMPLETION_PRECONDITION_FAILED'; END IF;
END
$precondition$;

CREATE OR REPLACE FUNCTION public.p6one_hr_record_contract_amendment(
 p_organization_id uuid,p_employee_id uuid,p_contract_id uuid,p_expected_updated_at timestamptz,p_amendment_id uuid,
 p_effective_on date,p_activity_rate numeric,p_days jsonb,p_document_id uuid,p_version_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 actor uuid:=auth.uid();
 old_contract public.hr_employee_contracts;
 next_contract public.hr_employee_contracts;
 reference public.hr_work_schedules;
 binding text; bucket_name text; object_name text;
 full_hours jsonb; full_total numeric; next_total numeric; next_workdays integer; reference_workdays integer;
 day text; morning numeric; afternoon numeric; dated_pattern jsonb;
 days constant text[]:=ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  OR NOT coalesce(public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin'),false)
  OR public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources','WRITE','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources','APPROVE','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources','READ','reporting',p_organization_id) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'documents','READ','document',p_document_id) IS NOT TRUE
  OR NOT EXISTS(SELECT 1 FROM p6one_hr_amendment_ged_private.authorized_run() g
   WHERE (g.tenant_id,g.employee_id,g.contract_id,g.version_id)=(p_organization_id,p_employee_id,p_contract_id,p_version_id)
    AND g.depositor=actor AND g.expires_at>statement_timestamp())
 THEN RAISE EXCEPTION 'RH_AMENDMENT_DENIED' USING ERRCODE='42501'; END IF;
 IF p_employee_id IS NULL OR p_contract_id IS NULL OR p_expected_updated_at IS NULL OR p_amendment_id IS NULL
  OR p_document_id IS NULL OR p_version_id IS NULL OR p_effective_on IS NULL OR NOT isfinite(p_effective_on)
  OR p_activity_rate IS NULL OR p_activity_rate NOT BETWEEN 0.001 AND 1
  OR p_activity_rate<>round(p_activity_rate,3) OR jsonb_typeof(p_days) IS DISTINCT FROM 'object'
  OR (SELECT count(*) FROM jsonb_object_keys(p_days))<>7
 THEN RAISE EXCEPTION 'RH_AMENDMENT_TERMS_INVALID' USING ERRCODE='22023'; END IF;

 PERFORM 1 FROM public.hr_employees e WHERE e.organization_id=p_organization_id AND e.id=p_employee_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO old_contract FROM public.hr_employee_contracts c WHERE c.organization_id=p_organization_id
   AND c.employee_id=p_employee_id AND c.id=p_contract_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT v.metadata->>'privateFileReference' INTO binding
 FROM public.document_versions v JOIN public.platform_document_catalog d
  ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
 WHERE v.organization_id=p_organization_id AND v.id=p_version_id AND d.id=p_document_id
   AND d.archived_at IS NULL AND lower(d.status) IN ('approved','published')
   AND d.module_key IN ('resources','documents') AND d.category IN ('evidence','record')
   AND lower(v.classification)='internal' AND v.status='ACTIVE' FOR SHARE OF v,d;
 bucket_name:=split_part(binding,'/',3);
 object_name:=substring(binding from char_length('storage://'||bucket_name||'/')+1);
 p_days:=p6one_hr_amendment_ged_private.normalize_days(p_days);
 IF p_amendment_id IS DISTINCT FROM p_version_id OR NOT EXISTS(
  SELECT 1 FROM public.document_versions v WHERE (v.organization_id,v.document_id,v.id)=(p_organization_id,p_document_id,p_version_id)
   AND (v.metadata#>>'{hrAmendmentReservation,contractUpdatedAt}')::timestamptz=p_expected_updated_at
 ) OR p6one_hr_amendment_evidence_private.approved(p_organization_id,p_employee_id,p_contract_id,
      p_effective_on,p_activity_rate,p_days,p_document_id,p_version_id) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_AMENDMENT_DOCUMENT_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 IF binding IS NULL OR bucket_name !~ '^[a-z0-9][a-z0-9-]{0,62}$'
  OR object_name !~ ('^'||p_organization_id||'/'||p_document_id||'/'||p_version_id||'/[A-Za-z0-9][A-Za-z0-9._-]{0,123}[.][pP][dD][fF]$')
  OR NOT EXISTS(SELECT FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
     WHERE o.name=object_name AND o.bucket_id=bucket_name AND b.public IS FALSE
        AND lower(o.metadata->>'mimetype')='application/pdf' AND nullif(coalesce(o.metadata->>'eTag',o.metadata->>'etag'),'') IS NOT NULL)
 THEN RAISE EXCEPTION 'RH_AMENDMENT_DOCUMENT_UNAVAILABLE' USING ERRCODE='42501'; END IF;

 -- Validate the disclosed weekly terms against the existing canonical reference.
 SELECT * INTO reference FROM public.hr_work_schedules s
 WHERE s.organization_id=p_organization_id AND s.id=old_contract.work_schedule_id
   AND s.is_active AND s.schedule_type IN ('weekly_hours','custom') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_REFERENCE_REQUIRED' USING ERRCODE='22023'; END IF;
 full_hours:=jsonb_build_object('monday',reference.monday_hours,'tuesday',reference.tuesday_hours,'wednesday',reference.wednesday_hours,
  'thursday',reference.thursday_hours,'friday',reference.friday_hours,'saturday',reference.saturday_hours,'sunday',reference.sunday_hours);
 IF EXISTS(SELECT FROM jsonb_each(full_hours) h WHERE jsonb_typeof(h.value)<>'number' OR (h.value#>>'{}')::numeric NOT BETWEEN 0 AND 24)
 THEN RAISE EXCEPTION 'RH_AMENDMENT_REFERENCE_REQUIRED' USING ERRCODE='22023'; END IF;
 SELECT sum((value#>>'{}')::numeric),count(*) FILTER(WHERE (value#>>'{}')::numeric>0)
 INTO full_total,reference_workdays FROM jsonb_each(full_hours);
 next_total:=0; next_workdays:=0;
 FOREACH day IN ARRAY days LOOP
  IF jsonb_typeof(p_days->day) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(p_days->day))<>2
   OR coalesce(p_days->day->>'morningHours','') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$'
   OR coalesce(p_days->day->>'afternoonHours','') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$'
  THEN RAISE EXCEPTION 'RH_AMENDMENT_PATTERN_INVALID' USING ERRCODE='22023'; END IF;
  morning:=(p_days->day->>'morningHours')::numeric; afternoon:=(p_days->day->>'afternoonHours')::numeric;
  IF morning>12 OR afternoon>12 THEN RAISE EXCEPTION 'RH_AMENDMENT_PATTERN_INVALID' USING ERRCODE='22023'; END IF;
  next_total:=next_total+morning+afternoon;
  next_workdays:=next_workdays+(CASE WHEN morning+afternoon>0 THEN 1 ELSE 0 END);
 END LOOP;
 IF full_total<=0 OR round(next_total/nullif(full_total,0),3) IS DISTINCT FROM p_activity_rate
 THEN RAISE EXCEPTION 'RH_AMENDMENT_PATTERN_RATE_MISMATCH' USING ERRCODE='22023'; END IF;
 dated_pattern:=jsonb_build_object('days',p_days,'fullTimeReference',
    jsonb_build_object('sourceScheduleId',reference.id,'dailyHours',full_hours));

 SELECT * INTO next_contract FROM public.hr_employee_contracts c WHERE c.id=p_amendment_id
   AND c.organization_id=p_organization_id AND c.employee_id=p_employee_id;
 IF FOUND THEN
  IF next_contract.amends_contract_id IS DISTINCT FROM p_contract_id OR next_contract.amendment_version_id IS DISTINCT FROM p_version_id
   OR next_contract.start_date IS DISTINCT FROM p_effective_on OR next_contract.activity_rate IS DISTINCT FROM p_activity_rate
   OR next_contract.weekly_work_pattern IS DISTINCT FROM dated_pattern
  THEN RAISE EXCEPTION 'RH_AMENDMENT_REPLAY_CONFLICT' USING ERRCODE='23505'; END IF;
 ELSE
  IF old_contract.updated_at IS DISTINCT FROM p_expected_updated_at OR old_contract.is_primary IS NOT TRUE
   OR old_contract.is_active IS NOT TRUE OR old_contract.status NOT IN ('active','signed')
   OR old_contract.start_date IS NULL OR p_effective_on<=old_contract.start_date
   OR old_contract.end_date IS NOT NULL AND p_effective_on>old_contract.end_date
  THEN RAISE EXCEPTION 'RH_AMENDMENT_STALE_CONTRACT' USING ERRCODE='PT409'; END IF;
  IF EXISTS(SELECT FROM public.hr_employee_contracts c WHERE c.organization_id=p_organization_id AND c.employee_id=p_employee_id
    AND c.id<>old_contract.id AND c.is_primary AND c.status IN ('signed','active','ended')
    AND c.start_date<=coalesce(old_contract.end_date,'infinity') AND (c.end_date IS NULL OR c.end_date>=p_effective_on))
  OR EXISTS(SELECT FROM public.hr_time_activity_entries t WHERE t.organization_id=p_organization_id AND t.employee_id=p_employee_id
    AND t.activity_date>=p_effective_on AND (old_contract.end_date IS NULL OR t.activity_date<=old_contract.end_date)
    AND t.status='approved' AND t.validation_manager_status='approved')
  OR EXISTS(SELECT FROM public.hr_absence_requests a WHERE a.organization_id=p_organization_id AND a.employee_id=p_employee_id
    AND a.end_date>=p_effective_on AND (old_contract.end_date IS NULL OR a.start_date<=old_contract.end_date)
    AND a.status IN ('submitted','manager_approved','approved'))
  THEN RAISE EXCEPTION 'RH_AMENDMENT_DATED_SOURCE_CONFLICT' USING ERRCODE='PT409'; END IF;
  UPDATE public.hr_employee_contracts SET end_date=p_effective_on-1,is_active=false,updated_by=actor WHERE id=p_contract_id;
  next_contract:=old_contract;
  next_contract.id:=p_amendment_id;
  next_contract.amends_contract_id:=p_contract_id;
  next_contract.amendment_version_id:=p_version_id;
  next_contract.contract_number:=NULL;
  next_contract.start_date:=p_effective_on;
  next_contract.status:='active';
  next_contract.activity_rate:=p_activity_rate;
  next_contract.working_time_type:=CASE WHEN p_activity_rate=1 THEN 'full_time' ELSE 'part_time' END;
  next_contract.weekly_hours:=next_total;
  next_contract.daily_working_hours:=round(next_total/next_workdays,2);
  IF next_workdays<>reference_workdays THEN next_contract.annual_working_days:=NULL; END IF;
  next_contract.weekly_work_pattern:=dated_pattern;
  next_contract.weekly_pattern:=dated_pattern;
  next_contract.is_active:=true;
  next_contract.created_by:=actor;
  next_contract.updated_by:=actor;
  next_contract.created_at:=clock_timestamp();
  next_contract.updated_at:=next_contract.created_at;
  INSERT INTO public.hr_employee_contracts SELECT (next_contract).* RETURNING * INTO next_contract;
 END IF;
 RETURN jsonb_build_object('contractId',next_contract.id,'employeeId',p_employee_id,'effectiveOn',next_contract.start_date,
   'activityRate',next_contract.activity_rate,'versionId',p_version_id);
END
$body$;
CREATE FUNCTION public.p6one_hr_amendment_ged_context(p_tenant uuid,p_employee uuid,p_review_version uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 actor uuid:=auth.uid();
 run record;
 version public.document_versions;
 terms jsonb;
 uploaded boolean;
 ready boolean;
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
 THEN RETURN NULL; END IF;
 SELECT * INTO run FROM p6one_hr_amendment_ged_private.authorized_run() g
 WHERE g.tenant_id=p_tenant AND (
  p_review_version IS NULL AND g.employee_id=p_employee AND actor=g.depositor
  OR p_employee IS NULL AND g.version_id=p_review_version AND actor=g.reviewer
 )
  AND g.expires_at>statement_timestamp() AND g.depositor<>g.reviewer
  AND g.contract_id IS NOT NULL AND g.version_id IS NOT NULL;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF actor=run.depositor AND (
  NOT coalesce(public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin'),false)
  OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
 ) THEN RETURN NULL; END IF;
 SELECT * INTO version FROM public.document_versions v WHERE (v.organization_id,v.id)=(p_tenant,run.version_id);
 IF version.id IS NULL THEN
  IF actor<>run.depositor THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('role','deposit','employeeId',run.employee_id,'contractId',run.contract_id,'versionId',run.version_id,'current',NULL);
 END IF;
 terms:=version.metadata->'hrContractAmendment';
 IF terms->>'contractId' IS DISTINCT FROM run.contract_id::text OR terms->>'employeeId' IS DISTINCT FROM run.employee_id::text
 OR version.metadata#>>'{hrAmendmentReservation,depositor}' IS DISTINCT FROM run.depositor::text
 OR version.metadata#>>'{hrAmendmentReservation,reviewer}' IS DISTINCT FROM run.reviewer::text
 OR (p6one_hr_amendment_ged_private.bound_version(p_tenant,version.document_id,version.id)).id IS NULL
 OR actor=run.reviewer AND p6one_hr_amendment_ged_private.named_actor(p_tenant,version.document_id,version.id,actor,true) IS NOT TRUE
 THEN RETURN NULL; END IF;
 SELECT EXISTS(SELECT 1 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
   WHERE o.bucket_id='p6one-demo360-private' AND b.public IS FALSE
    AND o.name=p_tenant||'/'||version.document_id||'/'||version.id||'/contract-amendment.pdf'
    AND o.owner_id=run.depositor::text AND lower(o.metadata->>'mimetype')='application/pdf'
    AND coalesce(o.metadata->>'eTag',o.metadata->>'etag') ~ '^[0-9a-f]{32}$') INTO uploaded;
 ready:=actor=run.depositor
  AND public.p6one_authorize(p_tenant,'resources','APPROVE','tenant',NULL) IS TRUE
  AND public.p6one_authorize(p_tenant,'documents','READ','document',version.document_id) IS TRUE
  AND p6one_hr_amendment_evidence_private.approved(p_tenant,run.employee_id,run.contract_id,
      (terms->>'effectiveOn')::date,(terms->>'activityRate')::numeric,terms->'days',version.document_id,version.id);
 RETURN jsonb_build_object('role',CASE WHEN actor=run.depositor THEN 'deposit' ELSE 'review' END,
   'employeeId',run.employee_id,'contractId',run.contract_id,'versionId',run.version_id,
   'current',jsonb_build_object('documentId',version.document_id,'versionId',version.id,'state',version.status,
    'terms',terms,'uploaded',uploaded,'registrationAvailable',ready,
    'registered',EXISTS(SELECT 1 FROM public.hr_employee_contracts c WHERE
      (c.id,c.organization_id,c.employee_id,c.amends_contract_id,c.amendment_version_id)
      =(version.id,p_tenant,run.employee_id,run.contract_id,version.id)),
    'contractUpdatedAt',version.metadata#>>'{hrAmendmentReservation,contractUpdatedAt}'));
END
$body$;
ALTER FUNCTION public.p6one_hr_amendment_ged_context(uuid,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_amendment_ged_context(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_amendment_ged_context(uuid,uuid,uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
