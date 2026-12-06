BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF to_regprocedure('public.p6one_hr_record_contract_amendment(uuid,uuid,uuid,timestamptz,uuid,date,numeric,jsonb,uuid,uuid)') IS NOT NULL
 OR EXISTS(SELECT FROM (VALUES
   ('public.calculate_hr_employee_contract_costs()','373790f1fccc12767a913918d1bcf56c'),
   ('public.update_hr_employee_with_contract(uuid,jsonb)','73c778d4298263a35280c3380d97162c'),
   ('public.validate_hr_employee_contract_relations()','7baac5134132022147180cbc39da8e90'),
   ('public.p6one_hr_contract_editor_read(uuid,uuid)','d5816213217fc26bb1313ec6e7038de7')
 ) expected(signature,digest) WHERE NOT EXISTS(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature) AND p.proowner='postgres'::regrole
   AND md5(replace(p.prosrc,chr(13),''))=expected.digest
 ))
 THEN RAISE EXCEPTION 'SIRH_CONTRACT_AMENDMENT_DEPENDENCY_MISMATCH'; END IF;
END
$precondition$;
ALTER TABLE public.hr_employee_contracts
 ADD COLUMN amends_contract_id uuid REFERENCES public.hr_employee_contracts(id),
 ADD COLUMN amendment_version_id uuid REFERENCES public.document_versions(id),
 ADD CONSTRAINT rh_contract_amendment_link_ck CHECK((amends_contract_id IS NULL)=(amendment_version_id IS NULL));
CREATE UNIQUE INDEX rh_contract_amendment_predecessor_idx ON public.hr_employee_contracts(amends_contract_id) WHERE amends_contract_id IS NOT NULL;
CREATE UNIQUE INDEX rh_contract_amendment_ged_idx ON public.hr_employee_contracts(amendment_version_id) WHERE amendment_version_id IS NOT NULL;
CREATE FUNCTION public.p6one_hr_record_contract_amendment(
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
ALTER FUNCTION public.p6one_hr_record_contract_amendment(uuid,uuid,uuid,timestamptz,uuid,date,numeric,jsonb,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_record_contract_amendment(uuid,uuid,uuid,timestamptz,uuid,date,numeric,jsonb,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_record_contract_amendment(uuid,uuid,uuid,timestamptz,uuid,date,numeric,jsonb,uuid,uuid) TO authenticated;
-- Preserve historical state/status; current editing uses the exact effective interval.
DO $bridge$
DECLARE definition text; revised text;
BEGIN
 definition:=pg_get_functiondef('public.p6one_hr_contract_editor_read(uuid,uuid)'::regprocedure);
 revised:=replace(definition,'AND c.is_primary AND c.is_active',
  $filter$AND c.is_primary AND (
    (c.is_active AND c.amends_contract_id IS NULL)
    OR ((c.amends_contract_id IS NOT NULL OR EXISTS(SELECT FROM public.hr_employee_contracts successor WHERE successor.amends_contract_id=c.id))
        AND c.start_date<=CURRENT_DATE AND (c.end_date IS NULL OR c.end_date>=CURRENT_DATE))
  )$filter$);
 revised:=replace(revised,'c.maximum_leave_carryover','c.maximum_leave_carryover,c.amends_contract_id,c.is_active AS amendment_head');
 revised:=replace(revised,$old$'employee',employee,'contract',item,'references'$old$,
  $new$'employee',employee,'contract',item,'amendments',(
   SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.effective_on DESC,row.contract_id),'[]')
   FROM (SELECT c.id AS contract_id,c.amends_contract_id,c.start_date AS effective_on,c.activity_rate,v.document_id AS document_id,v.id AS version_id
     FROM public.hr_employee_contracts c JOIN public.document_versions v ON (v.organization_id,v.id)=(c.organization_id,c.amendment_version_id)
     WHERE c.organization_id=p_organization_id AND c.employee_id=p_employee_id
       AND public.p6one_authorize(p_organization_id,'documents','READ','document',v.document_id)
     ORDER BY c.start_date DESC,c.id LIMIT 30) row
  ),'references'$new$);
 IF revised=definition OR position('AS amendment_head' IN revised)=0 OR position('c.start_date<=CURRENT_DATE' IN revised)=0 OR position('c.id AS contract_id' IN revised)=0
 THEN RAISE EXCEPTION 'SIRH_CONTRACT_AMENDMENT_EDITOR_DRIFT'; END IF;
 EXECUTE revised;

 definition:=pg_get_functiondef('public.update_hr_employee_with_contract(uuid,jsonb)'::regprocedure);
 revised:=replace(definition,'    and contract.is_active = true',$filter$
    and ((contract.is_active AND contract.amends_contract_id IS NULL)
      OR ((contract.amends_contract_id IS NOT NULL OR EXISTS(SELECT FROM public.hr_employee_contracts successor WHERE successor.amends_contract_id=contract.id))
         AND contract.start_date<=CURRENT_DATE AND (contract.end_date IS NULL OR contract.end_date>=CURRENT_DATE)))$filter$);
 revised:=replace(revised,'  IF applies_contract AND current_contract.id IS NOT NULL THEN',
  $guard$  IF applies_contract AND EXISTS(SELECT FROM public.hr_employee_contracts successor WHERE successor.amends_contract_id=current_contract.id)
  THEN RAISE EXCEPTION 'RH_AMENDMENT_SUPERSEDED_CONTRACT' USING ERRCODE='PT409'; END IF;
  IF applies_contract AND current_contract.amendment_version_id IS NOT NULL AND EXISTS(
    SELECT FROM (
     SELECT canonical AS key,changes->legacy AS value FROM (VALUES
      ('start_date','contract_start_date'),('end_date','contract_end_date'),('activity_rate','activity_rate'),
      ('weekly_hours','weekly_hours'),('daily_working_hours','daily_working_hours'),('annual_working_days','annual_working_days'),
      ('working_time_type','working_time_type'),('work_schedule_id','work_schedule_id'),('status','contract_status')
     ) map(canonical,legacy) WHERE changes ? legacy
     UNION ALL SELECT key,value FROM jsonb_each(coalesce(changes->'contract_patch','{}'))
    ) requested
    WHERE key IN ('start_date','end_date','activity_rate','weekly_hours','daily_working_hours','annual_working_days',
      'working_time_type','work_schedule_id','status','weekly_work_pattern','weekly_pattern')
      AND (to_jsonb(jsonb_populate_record(current_contract,jsonb_build_object(key,value)))->key) IS DISTINCT FROM (to_jsonb(current_contract)->key)
  ) THEN RAISE EXCEPTION 'RH_AMENDMENT_ISSUED_TERMS_REQUIRE_NEW_VERSION' USING ERRCODE='PT409'; END IF;
  IF applies_contract AND current_contract.id IS NOT NULL THEN$guard$);
 IF revised=definition OR position('contract.start_date<=CURRENT_DATE' IN revised)=0 OR position('RH_AMENDMENT_SUPERSEDED_CONTRACT' IN revised)=0
 THEN RAISE EXCEPTION 'SIRH_CONTRACT_AMENDMENT_COMMAND_DRIFT'; END IF;
 EXECUTE revised;
END
$bridge$;
DO $directory$
DECLARE definition text; revised text;
BEGIN
 IF NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('public.hr_employee_overview')
      AND relkind='v' AND reloptions=ARRAY['security_invoker=true']::text[])
 THEN RAISE EXCEPTION 'SIRH_CONTRACT_AMENDMENT_DIRECTORY_SECURITY_DRIFT'; END IF;
 definition:=pg_get_viewdef('public.hr_employee_overview'::regclass,true);
 revised:=replace(definition,'contract.is_primary = true AND contract.is_active = true',
  $filter$contract.is_primary = true AND (
    (contract.is_active = true AND contract.amends_contract_id IS NULL)
    OR ((contract.amends_contract_id IS NOT NULL OR EXISTS(
       SELECT FROM public.hr_employee_contracts successor WHERE successor.amends_contract_id=contract.id))
       AND contract.start_date<=CURRENT_DATE AND (contract.end_date IS NULL OR contract.end_date>=CURRENT_DATE))
  )$filter$);
 IF revised=definition THEN RAISE EXCEPTION 'SIRH_CONTRACT_AMENDMENT_DIRECTORY_DRIFT'; END IF;
 EXECUTE 'CREATE OR REPLACE VIEW public.hr_employee_overview WITH (security_invoker=true) AS '||revised;
END
$directory$;
NOTIFY pgrst,'reload schema';
COMMIT;
