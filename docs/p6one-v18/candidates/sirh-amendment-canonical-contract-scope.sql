BEGIN;
-- Keep reporting as a separate authority. A named delegate can instead use the
-- exact contract, subject to all current role, licence, AAL2 and GED checks.
DO $guard$
DECLARE expected record;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
 ('p6one_hr_amendment_ged_private.can_prepare(uuid)', '5fd85345cc444ed5ca56759886e68346'),
 ('p6one_hr_amendment_ged_private.storage_allowed(uuid,uuid,uuid,boolean)', '09191e26004097a0ed709e968fc25903'),
 ('public.p6one_hr_amendment_ged_command(uuid,uuid,text,jsonb,text)', '289589a25911744ea809024432d1abdc'),
 ('public.p6one_hr_amendment_ged_context(uuid,uuid,uuid)', 'c58083e5989f4e1ea31ec33706995606'),
 ('public.p6one_hr_record_contract_amendment(uuid,uuid,uuid,timestamp with time zone,uuid,date,numeric,jsonb,uuid,uuid)', '389be3d57860b77158bb6d5dbb7bd8d3')
 ) signatures(signature,digest)
 LOOP
  IF md5(pg_get_functiondef(to_regprocedure(expected.signature))) IS DISTINCT FROM expected.digest
  THEN RAISE EXCEPTION 'RH_AMENDMENT_SCOPE_BASELINE_CHANGED %',expected.signature; END IF;
 END LOOP;
END
$guard$;

CREATE FUNCTION p6one_hr_amendment_ged_private.can_read_contract_terms(p_tenant uuid,p_contract uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $contract$
 SELECT CASE
  WHEN p_tenant IS NULL OR p_contract IS NULL OR auth.uid() IS NULL
    OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  THEN false
  WHEN (public.p6one_authorization_decision(p_tenant,'resources','READ','contract',p_contract)->>'source')='explicit_deny'
  THEN false
  WHEN public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant)
  THEN true
  WHEN (public.p6one_authorization_decision(p_tenant,'resources','READ','reporting',p_tenant)->>'source')='explicit_deny'
  THEN false
  ELSE public.p6one_authorize(p_tenant,'resources','READ','contract',p_contract) AND EXISTS (
   SELECT 1 FROM public.canonical_access_grants g
   WHERE (g.organization_id,g.user_id,g.module_key,g.permission_key,g.scope_key,g.scope_id,g.effect)
     =(p_tenant,auth.uid(),'resources','READ','contract',p_contract,'allow')
    AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
    AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
  )
 END
$contract$;
CREATE FUNCTION p6one_hr_amendment_ged_private.can_prepare(p_tenant uuid,p_contract uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $prepare$
 SELECT coalesce(public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin'),false)
   AND public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS TRUE
   AND public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS TRUE
   AND public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS TRUE
   AND public.p6one_authorize(p_tenant,'resources','APPROVE','tenant',NULL) IS TRUE
   AND p6one_hr_amendment_ged_private.can_read_contract_terms(p_tenant,p_contract) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS TRUE
$prepare$;
REVOKE ALL ON FUNCTION p6one_hr_amendment_ged_private.can_read_contract_terms(uuid,uuid), p6one_hr_amendment_ged_private.can_prepare(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION p6one_hr_amendment_ged_private.storage_allowed(p_tenant uuid, p_document uuid, p_version uuid, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE v public.document_versions; actor uuid:=auth.uid(); reservation jsonb; is_depositor boolean; is_reviewer boolean;
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL THEN RETURN false; END IF;
 v:=p6one_hr_amendment_ged_private.bound_version(p_tenant,p_document,p_version);
 IF v.id IS NULL THEN RETURN false; END IF;
 reservation:=v.metadata->'hrAmendmentReservation';
 is_depositor:=actor::text=reservation->>'depositor';
 is_reviewer:=coalesce(actor::text=reservation->>'reviewer',false);
 IF v.status='ACTIVE' AND NOT p_write
 THEN RETURN coalesce((is_depositor OR is_reviewer)
   AND public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL)
   AND public.p6one_authorize(p_tenant,'documents','READ','document',p_document)
   AND public.p6one_authorize(p_tenant,'documents','READ','document',p_version),false); END IF;
 IF v.status<>'PENDING' OR NOT EXISTS(SELECT FROM p6one_hr_amendment_ged_private.authorized_run() g
   WHERE (g.tenant_id,g.version_id)=(p_tenant,p_version) AND g.expires_at>statement_timestamp()
     AND g.depositor::text=reservation->>'depositor' AND g.reviewer::text=reservation->>'reviewer'
   UNION ALL SELECT FROM p6one_hr_amendment_ged_private.ongoing_admission(p_tenant,p_version))
 THEN RETURN false; END IF;
 IF p_write AND NOT coalesce(is_depositor,false) THEN RETURN false; END IF;
 IF reservation->>'admission'='canonical' AND is_depositor AND p_write
  AND NOT p6one_hr_amendment_ged_private.can_prepare(p_tenant,(v.metadata#>>'{hrContractAmendment,contractId}')::uuid) THEN RETURN false; END IF;
 RETURN coalesce((is_depositor OR NOT p_write AND is_reviewer)
   AND p6one_hr_amendment_ged_private.named_actor(p_tenant,p_document,p_version,actor,is_reviewer),false);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$function$;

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
   AND lower(o.metadata->>'mimetype')='application/pdf' AND coalesce(o.metadata->>'eTag',o.metadata->>'etag') ~ '^[0-9a-f]{32}$'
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
    AND coalesce(o.metadata->>'eTag',o.metadata->>'etag') ~ '^[0-9a-f]{32}$') INTO uploaded;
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

CREATE OR REPLACE FUNCTION public.p6one_hr_record_contract_amendment(p_organization_id uuid, p_employee_id uuid, p_contract_id uuid, p_expected_updated_at timestamp with time zone, p_amendment_id uuid, p_effective_on date, p_activity_rate numeric, p_days jsonb, p_document_id uuid, p_version_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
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
  OR p6one_hr_amendment_ged_private.can_read_contract_terms(p_organization_id,p_contract_id) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'documents','READ','document',p_document_id) IS NOT TRUE
  OR NOT EXISTS(SELECT 1 FROM p6one_hr_amendment_ged_private.authorized_run() g
   WHERE (g.tenant_id,g.employee_id,g.contract_id,g.version_id)=(p_organization_id,p_employee_id,p_contract_id,p_version_id)
    AND g.depositor=actor AND g.expires_at>statement_timestamp()
   UNION ALL SELECT 1 FROM p6one_hr_amendment_ged_private.ongoing_admission(p_organization_id,p_version_id) g
   WHERE g.employee_id=p_employee_id AND g.contract_id=p_contract_id AND g.depositor=actor AND g.reviewer IS NOT NULL)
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
$function$;
NOTIFY pgrst,'reload schema';
COMMIT;
