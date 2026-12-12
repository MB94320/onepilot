BEGIN;
-- Storage implements the same ETag with or without HTTP quotes. Verify its
-- shape and retain the original value for the inspection and audit comparisons.
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('p6one_hr_amendment_ged_command(uuid,uuid,text,jsonb,text)'::regprocedure)) <> '7a4c033cabbb5f1dcf008a944a2b60a0'
 THEN RAISE EXCEPTION 'SIRH_GED_ETAG_BASELINE_CHANGED'; END IF;
 IF md5(pg_get_functiondef('p6one_hr_amendment_ged_context(uuid,uuid,uuid)'::regprocedure)) <> '19c4076b2ff9d2cfe1a84c6ae6535223'
 THEN RAISE EXCEPTION 'SIRH_GED_ETAG_BASELINE_CHANGED'; END IF;
END
$guard$;
CREATE OR REPLACE FUNCTION public.p6one_hr_amendment_ged_command(p_tenant uuid, p_version uuid, p_action text, p_input jsonb DEFAULT NULL::jsonb, p_etag text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 g record; v public.document_versions; contract public.hr_employee_contracts; file storage.objects;
 actor uuid:=auth.uid(); terms jsonb; reservation jsonb; v_document uuid; path text; etag text;
 effective date; activity numeric; recorded_at timestamptz;
 ongoing boolean:=false; employee uuid; target_contract uuid;
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  OR p_action IS NULL OR (p_version IS NULL OR p_action NOT IN('reserve','inspect','approve','reject','cancel'))
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM p6one_hr_amendment_ged_private.authorized_run()
 WHERE (tenant_id,version_id)=(p_tenant,p_version) AND expires_at>statement_timestamp()
   AND depositor IS NOT NULL AND reviewer IS NOT NULL AND depositor<>reviewer;
 IF NOT FOUND THEN
  ongoing:=true;
  SELECT * INTO g FROM p6one_hr_amendment_ged_private.ongoing_admission(p_tenant,p_version);
  IF p_action='reserve' AND NOT FOUND THEN
   employee:=(p_input->>'employeeId')::uuid;
   target_contract:=(p_input->>'contractId')::uuid;
   IF NOT p6one_hr_amendment_ged_private.can_prepare(p_tenant,target_contract)
    THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
   SELECT p_tenant AS tenant_id,employee AS employee_id,target_contract AS contract_id,p_version AS version_id,
    actor AS depositor,NULL::uuid AS reviewer,'infinity'::timestamptz AS expires_at INTO g;
  END IF;
 END IF;
 IF g.employee_id IS NULL OR g.contract_id IS NULL
  OR (CASE WHEN p_action IN ('reserve','cancel') THEN actor IS DISTINCT FROM g.depositor
        WHEN ongoing AND p_action='inspect' AND g.reviewer IS NULL THEN actor=g.depositor
        ELSE actor IS DISTINCT FROM g.reviewer END)
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CLOSED_OR_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('hr-amendment-contract:'||p_tenant||':'||g.contract_id,0));

 SELECT * INTO contract FROM public.hr_employee_contracts c WHERE c.organization_id=p_tenant AND c.employee_id=g.employee_id
   AND c.id=g.contract_id AND c.is_active AND c.is_primary AND c.status IN ('active','signed') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_STALE_CONTRACT' USING ERRCODE='PT409'; END IF;
 SELECT * INTO v FROM public.document_versions r WHERE (r.organization_id,r.id)=(p_tenant,p_version) FOR UPDATE;

 IF p_action='cancel' THEN
  IF NOT ongoing OR NOT p6one_hr_amendment_ged_private.can_prepare(p_tenant,g.contract_id) OR p_input IS NOT NULL OR p_etag IS NOT NULL
   OR v.status IS DISTINCT FROM 'PENDING'
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
  UPDATE public.document_versions SET status='REJECTED',
   metadata=metadata||jsonb_build_object('hrAmendmentCancelled',statement_timestamp()) WHERE id=v.id;
  UPDATE public.platform_document_catalog SET status='rejected'
   WHERE (organization_id,id)=(p_tenant,v.document_id) AND phase='contract-amendment' AND status='review' AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409'; END IF;
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(actor,p_tenant,'hr.contract_amendment.document_cancelled','document_version',p_version,'success',
   jsonb_build_object('documentId',v.document_id,'versionId',p_version,'contractId',g.contract_id));
  RETURN jsonb_build_object('documentId',v.document_id,'versionId',p_version,'state','REJECTED','terms',v.metadata->'hrContractAmendment');
 END IF;

 IF p_action='reserve' THEN
  IF ongoing AND NOT p6one_hr_amendment_ged_private.can_prepare(p_tenant,g.contract_id)
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
  IF NOT coalesce(public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin'),false)
   OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS NOT TRUE
   OR p6one_hr_amendment_ged_private.can_read_contract_terms(p_tenant,g.contract_id) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
  IF p_etag IS NOT NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR octet_length(p_input::text)>6000
   OR EXISTS(SELECT FROM jsonb_object_keys(p_input) k WHERE k NOT IN ('effectiveOn','activityRate','days','contractUpdatedAt','employeeId','contractId'))
   OR ongoing AND ((p_input->>'employeeId')::uuid IS DISTINCT FROM g.employee_id
      OR (p_input->>'contractId')::uuid IS DISTINCT FROM g.contract_id)
   OR NOT ongoing AND (p_input ? 'employeeId' OR p_input ? 'contractId')
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_TERMS_INVALID' USING ERRCODE='22023'; END IF;
  effective:=(p_input->>'effectiveOn')::date;
  activity:=(p_input->>'activityRate')::numeric;
  IF effective IS NULL OR NOT isfinite(effective) OR effective<=contract.start_date
   OR contract.end_date IS NOT NULL AND effective>contract.end_date
   OR activity IS NULL OR activity NOT BETWEEN .001 AND 1 OR activity<>round(activity,3)
   OR contract.updated_at IS DISTINCT FROM (p_input->>'contractUpdatedAt')::timestamptz
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_TERMS_INVALID' USING ERRCODE='22023'; END IF;
  terms:=jsonb_build_object('contractId',g.contract_id,'employeeId',g.employee_id,'effectiveOn',effective,
   'activityRate',activity,'days',p6one_hr_amendment_ged_private.normalize_days(p_input->'days'));

  IF ongoing AND v.id IS NULL AND EXISTS(
   SELECT 1 FROM public.document_versions existing
   WHERE existing.organization_id=p_tenant AND existing.status IN ('PENDING','ACTIVE')
    AND existing.metadata->>'source'='P6ONE_HR_CONTRACT_AMENDMENT'
    AND existing.metadata#>>'{hrContractAmendment,contractId}'=g.contract_id::text
    AND existing.metadata#>>'{hrAmendmentReservation,depositor}'=actor::text)
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409'; END IF;
  IF v.id IS NOT NULL THEN
   IF (p6one_hr_amendment_ged_private.bound_version(p_tenant,v.document_id,v.id)).id IS NULL
    OR v.metadata->'hrContractAmendment' IS DISTINCT FROM terms
    OR v.metadata#>>'{hrAmendmentReservation,depositor}' IS DISTINCT FROM actor::text
    OR NOT ongoing AND v.metadata#>>'{hrAmendmentReservation,reviewer}' IS DISTINCT FROM g.reviewer::text
    OR ongoing AND v.metadata#>>'{hrAmendmentReservation,admission}' IS DISTINCT FROM 'canonical'
    OR (v.metadata#>>'{hrAmendmentReservation,contractUpdatedAt}')::timestamptz IS DISTINCT FROM contract.updated_at
   THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409'; END IF;
   v_document:=v.document_id;
  ELSE
   v_document:=gen_random_uuid();
   path:=p_tenant||'/'||v_document||'/'||p_version||'/contract-amendment.pdf';
   INSERT INTO public.platform_document_catalog(id,organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference)
   VALUES(v_document,p_tenant,p6one_delivery.next_number(p_tenant,'document'),'Avenant au contrat de travail',
    'resources','contract-amendment','evidence','PDF','1','review',g.contract_id::text);
   reservation:=jsonb_build_object('depositor',actor,'reviewer',g.reviewer,'contractUpdatedAt',contract.updated_at);
   IF ongoing THEN reservation:=reservation||jsonb_build_object('admission','canonical'); END IF;
   INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,classification,status)
   VALUES(p_version,p_tenant,v_document,1,jsonb_build_object('source','P6ONE_HR_CONTRACT_AMENDMENT',
    'privateFileReference','storage://p6one-demo360-private/'||path,'hrContractAmendment',terms,'hrAmendmentReservation',reservation),
    'INTERNAL','PENDING') RETURNING * INTO v;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(actor,p_tenant,'hr.contract_amendment.document_reserved','document_version',p_version,'success',
     terms||jsonb_build_object('documentId',v_document,'versionId',p_version));
  END IF;
  RETURN jsonb_build_object('documentId',v_document,'versionId',p_version,'state',v.status,
    'bucket','p6one-demo360-private','path',p_tenant||'/'||v_document||'/'||p_version||'/contract-amendment.pdf',
    'terms',terms,'contractUpdatedAt',contract.updated_at);
 END IF;

 IF p_input IS NOT NULL OR v.id IS NULL OR v.status NOT IN ('PENDING','ACTIVE','REJECTED')
  OR (p6one_hr_amendment_ged_private.bound_version(p_tenant,v.document_id,v.id)).id IS NULL
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
 v_document:=v.document_id;
 terms:=v.metadata->'hrContractAmendment';
 reservation:=v.metadata->'hrAmendmentReservation';
 IF terms->>'contractId' IS DISTINCT FROM g.contract_id::text OR terms->>'employeeId' IS DISTINCT FROM g.employee_id::text
  OR reservation->>'depositor' IS DISTINCT FROM g.depositor::text
  OR reservation->>'reviewer' IS DISTINCT FROM actor::text
     AND NOT (ongoing AND p_action='inspect' AND reservation->>'reviewer' IS NULL AND v.status='PENDING')
  OR (reservation->>'contractUpdatedAt')::timestamptz IS DISTINCT FROM contract.updated_at
  OR p6one_hr_amendment_ged_private.named_actor(p_tenant,v_document,p_version,actor,true) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;

 path:=p_tenant||'/'||v_document||'/'||p_version||'/contract-amendment.pdf';
 IF v.status='REJECTED' THEN
  IF p_action='inspect' OR p_action='reject' AND p_etag=v.metadata#>>'{hrAmendmentDecision,etag}'
  THEN RETURN jsonb_build_object('documentId',v_document,'versionId',p_version,'state','REJECTED','terms',terms); END IF;
  RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409';
 END IF;
 IF ongoing AND p_action='inspect' AND reservation->>'reviewer' IS NULL THEN
  UPDATE public.document_versions SET metadata=jsonb_set(metadata,'{hrAmendmentReservation,reviewer}',to_jsonb(actor))
  WHERE id=v.id AND organization_id=p_tenant;
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(actor,p_tenant,'hr.contract_amendment.document_review_started','document_version',p_version,'success',
   jsonb_build_object('documentId',v_document,'versionId',p_version,'contractId',g.contract_id));
 END IF;
 IF p6one_demo_ged.object_allowed(path,false) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DOWNLOAD_DENIED' USING ERRCODE='42501'; END IF;

 SELECT o.* INTO file FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
 WHERE o.bucket_id='p6one-demo360-private' AND b.public IS FALSE AND o.name=path AND o.owner_id=g.depositor::text
   AND lower(o.metadata->>'mimetype')='application/pdf' AND coalesce(o.metadata->>'eTag',o.metadata->>'etag') ~ '^([0-9a-f]{32}|"[0-9a-f]{32}")$'
 FOR SHARE OF o;
 IF file.id IS NULL THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_FILE_UNAVAILABLE' USING ERRCODE='PT409'; END IF;
 etag:=coalesce(file.metadata->>'eTag',file.metadata->>'etag');
 IF p_action='inspect' THEN
  IF p_etag IS NOT NULL THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_TERMS_INVALID' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('documentId',v_document,'versionId',p_version,'state',v.status,'terms',terms,
    'bucket',file.bucket_id,'path',file.name,'etag',etag,'objectId',file.id);
 END IF;
 IF p_etag IS DISTINCT FROM etag THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_FILE_CHANGED' USING ERRCODE='PT409'; END IF;
 IF v.status='ACTIVE' THEN
  IF p_action='approve' AND v.metadata#>>'{hrAmendmentDecision,etag}'=etag
  THEN RETURN jsonb_build_object('documentId',v_document,'versionId',p_version,'state','ACTIVE','terms',terms); END IF;
  RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409';
 END IF;

 recorded_at:=clock_timestamp();
 UPDATE public.document_versions SET status=CASE WHEN p_action='approve' THEN 'ACTIVE' ELSE 'REJECTED' END,
   metadata=metadata||jsonb_build_object('hrAmendmentDecision',jsonb_build_object('etag',etag,'reviewedAt',recorded_at,'reviewer',actor))
 WHERE organization_id=p_tenant AND id=p_version AND status='PENDING' RETURNING * INTO v;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409'; END IF;
 UPDATE public.platform_document_catalog SET status=CASE WHEN p_action='approve' THEN 'approved' ELSE 'rejected' END
 WHERE organization_id=p_tenant AND id=v_document AND status='review' AND phase='contract-amendment' AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409'; END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata,occurred_at)
 VALUES(actor,p_tenant,CASE WHEN p_action='approve' THEN 'hr.contract_amendment.document_approved' ELSE 'hr.contract_amendment.document_rejected' END,
   'document_version',p_version,'success',
   terms||jsonb_build_object('documentId',v_document,'versionId',p_version,'objectId',file.id,'uploadedBy',g.depositor,'etag',etag),recorded_at);
 RETURN jsonb_build_object('documentId',v_document,'versionId',p_version,'state',v.status,'terms',terms);
END
$function$;

CREATE OR REPLACE FUNCTION public.p6one_hr_amendment_ged_context(p_tenant uuid, p_employee uuid, p_review_version uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 actor uuid:=auth.uid();
 run record;
 version public.document_versions;
 terms jsonb;
 uploaded boolean;
 ready boolean;
 ongoing boolean:=false;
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
 IF NOT FOUND THEN
  ongoing:=true;
  IF p_review_version IS NOT NULL AND p_employee IS NULL THEN
   SELECT * INTO run FROM p6one_hr_amendment_ged_private.ongoing_admission(p_tenant,p_review_version);
   IF NOT FOUND OR actor=run.depositor OR run.reviewer IS NOT NULL AND run.reviewer<>actor THEN RETURN NULL; END IF;
  ELSIF p_employee IS NOT NULL AND p_review_version IS NULL THEN
   SELECT p_tenant AS tenant_id,p_employee AS employee_id,c.id AS contract_id,
    gen_random_uuid() AS version_id,actor AS depositor,NULL::uuid AS reviewer,'infinity'::timestamptz AS expires_at
   INTO run FROM public.hr_employee_contracts c WHERE c.organization_id=p_tenant AND c.employee_id=p_employee
    AND c.is_active AND c.is_primary AND c.status IN ('active','signed')
   ORDER BY c.start_date DESC,c.id LIMIT 1;
   IF NOT FOUND OR NOT p6one_hr_amendment_ged_private.can_prepare(p_tenant,run.contract_id) THEN RETURN NULL; END IF;
   SELECT * INTO version FROM public.document_versions v
   WHERE v.organization_id=p_tenant AND v.status IN ('PENDING','ACTIVE')
    AND v.metadata->>'source'='P6ONE_HR_CONTRACT_AMENDMENT'
    AND v.metadata#>>'{hrAmendmentReservation,admission}'='canonical'
    AND v.metadata#>>'{hrAmendmentReservation,depositor}'=actor::text
    AND v.metadata#>>'{hrContractAmendment,employeeId}'=p_employee::text
    AND v.metadata#>>'{hrContractAmendment,contractId}'=run.contract_id::text
   ORDER BY v.id LIMIT 1;
   IF version.id IS NOT NULL THEN
    SELECT * INTO run FROM p6one_hr_amendment_ged_private.ongoing_admission(p_tenant,version.id);
    IF NOT FOUND THEN RETURN NULL; END IF;
   END IF;
  ELSE RETURN NULL; END IF;
 END IF;
 IF actor=run.depositor AND (
  NOT coalesce(public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin'),false)
  OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS NOT TRUE
  OR p6one_hr_amendment_ged_private.can_read_contract_terms(p_tenant,run.contract_id) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
 ) THEN RETURN NULL; END IF;
 SELECT * INTO version FROM public.document_versions v WHERE (v.organization_id,v.id)=(p_tenant,run.version_id);
 IF version.id IS NULL THEN
  IF actor<>run.depositor THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('role','deposit','employeeId',run.employee_id,'contractId',run.contract_id,'versionId',run.version_id,'ongoing',ongoing,'current',NULL,
   'contractUpdatedAt',(SELECT c.updated_at FROM public.hr_employee_contracts c WHERE (c.organization_id,c.employee_id,c.id)=(p_tenant,run.employee_id,run.contract_id)));
 END IF;
 terms:=version.metadata->'hrContractAmendment';
 IF terms->>'contractId' IS DISTINCT FROM run.contract_id::text OR terms->>'employeeId' IS DISTINCT FROM run.employee_id::text
 OR version.metadata#>>'{hrAmendmentReservation,depositor}' IS DISTINCT FROM run.depositor::text
 OR version.metadata#>>'{hrAmendmentReservation,reviewer}' IS DISTINCT FROM run.reviewer::text
 OR (p6one_hr_amendment_ged_private.bound_version(p_tenant,version.document_id,version.id)).id IS NULL
 OR actor<>run.depositor AND p6one_hr_amendment_ged_private.named_actor(p_tenant,version.document_id,version.id,actor,true) IS NOT TRUE
 THEN RETURN NULL; END IF;
 SELECT EXISTS(SELECT 1 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
   WHERE o.bucket_id='p6one-demo360-private' AND b.public IS FALSE
    AND o.name=p_tenant||'/'||version.document_id||'/'||version.id||'/contract-amendment.pdf'
    AND o.owner_id=run.depositor::text AND lower(o.metadata->>'mimetype')='application/pdf'
    AND coalesce(o.metadata->>'eTag',o.metadata->>'etag') ~ '^([0-9a-f]{32}|"[0-9a-f]{32}")$') INTO uploaded;
 ready:=actor=run.depositor
  AND public.p6one_authorize(p_tenant,'resources','APPROVE','tenant',NULL) IS TRUE
  AND public.p6one_authorize(p_tenant,'documents','READ','document',version.document_id) IS TRUE
  AND p6one_hr_amendment_evidence_private.approved(p_tenant,run.employee_id,run.contract_id,
      (terms->>'effectiveOn')::date,(terms->>'activityRate')::numeric,terms->'days',version.document_id,version.id);
 RETURN jsonb_build_object('role',CASE WHEN actor=run.depositor THEN 'deposit' ELSE 'review' END,
   'employeeId',run.employee_id,'contractId',run.contract_id,'versionId',run.version_id,'ongoing',ongoing,
   'current',jsonb_build_object('documentId',version.document_id,'versionId',version.id,'state',version.status,
    'terms',terms,'uploaded',uploaded,'registrationAvailable',ready,
    'registered',EXISTS(SELECT 1 FROM public.hr_employee_contracts c WHERE
      (c.id,c.organization_id,c.employee_id,c.amends_contract_id,c.amendment_version_id)
      =(version.id,p_tenant,run.employee_id,run.contract_id,version.id)),
    'contractUpdatedAt',version.metadata#>>'{hrAmendmentReservation,contractUpdatedAt}'));
END
$function$;
COMMIT;
