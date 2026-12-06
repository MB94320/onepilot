BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF to_regnamespace('p6one_hr_amendment_ged_private') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_amendment_ged_command(uuid,uuid,text,jsonb,text)') IS NOT NULL
 OR to_regprocedure('p6one_hr_amendment_evidence_private.approved(uuid,uuid,uuid,date,numeric,jsonb,uuid,uuid)') IS NULL
 OR NOT EXISTS(SELECT FROM pg_proc p WHERE oid='p6one_demo_ged.object_allowed(text,boolean)'::regprocedure
    AND p.prosecdef AND p.proowner='postgres'::regrole AND md5(replace(p.prosrc,chr(13),''))='80339492598bd0ed7c51b656c86f10c9')
 OR EXISTS(SELECT FROM storage.objects o WHERE o.bucket_id='p6one-demo360-private' AND o.name LIKE '%/contract-amendment.pdf')
 THEN RAISE EXCEPTION 'SIRH_AMENDMENT_GED_PRODUCER_DEPENDENCY_MISMATCH'; END IF;
END
$precondition$;

CREATE SCHEMA p6one_hr_amendment_ged_private;
REVOKE ALL ON SCHEMA p6one_hr_amendment_ged_private FROM PUBLIC,anon,authenticated,service_role;

-- An exact future authorization may replace this one-row-or-empty configuration.
-- Installing the producer cannot open the admission.
CREATE FUNCTION p6one_hr_amendment_ged_private.authorized_run()
RETURNS TABLE(tenant_id uuid,employee_id uuid,contract_id uuid,version_id uuid,depositor uuid,reviewer uuid,expires_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $closed$
 SELECT NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::uuid,NULL::timestamptz WHERE false
$closed$;

CREATE FUNCTION p6one_hr_amendment_ged_private.normalize_days(p_days jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE day text; morning numeric; afternoon numeric; normalized jsonb:='{}';
BEGIN
 IF jsonb_typeof(p_days) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(p_days))<>7
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_TERMS_INVALID' USING ERRCODE='22023'; END IF;
 FOREACH day IN ARRAY ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] LOOP
  IF jsonb_typeof(p_days->day) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(p_days->day))<>2
   OR coalesce(p_days->day->>'morningHours','') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$'
   OR coalesce(p_days->day->>'afternoonHours','') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$'
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_TERMS_INVALID' USING ERRCODE='22023'; END IF;
  morning:=(p_days->day->>'morningHours')::numeric;
  afternoon:=(p_days->day->>'afternoonHours')::numeric;
  IF morning>12 OR afternoon>12 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_TERMS_INVALID' USING ERRCODE='22023'; END IF;
  normalized:=normalized||jsonb_build_object(day,jsonb_build_object(
   'morningHours',trim_scale(morning)::text,'afternoonHours',trim_scale(afternoon)::text));
 END LOOP;
 RETURN normalized;
END
$body$;

-- Common managed GED row. No generic document qualifies by filename alone.
CREATE FUNCTION p6one_hr_amendment_ged_private.bound_version(p_tenant uuid,p_document uuid,p_version uuid)
RETURNS public.document_versions LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT v FROM public.document_versions v JOIN public.platform_document_catalog d
   ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
 WHERE (v.organization_id,v.document_id,v.id)=(p_tenant,p_document,p_version)
   AND d.module_key='resources' AND d.phase='contract-amendment' AND d.category='evidence' AND d.archived_at IS NULL
   AND v.classification='INTERNAL' AND v.metadata->>'source'='P6ONE_HR_CONTRACT_AMENDMENT'
   AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||p_tenant||'/'||p_document||'/'||p_version||'/contract-amendment.pdf'
$fn$;

CREATE FUNCTION p6one_hr_amendment_ged_private.named_actor(
 p_tenant uuid,p_document uuid,p_version uuid,p_actor uuid,p_review boolean
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p_actor IS NOT NULL AND public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','READ','document',p_document) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','READ','document',p_version) IS TRUE
   AND CASE WHEN p_review THEN public.p6one_authorize(p_tenant,'documents','APPROVE','document',p_version) IS TRUE
    ELSE public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS TRUE END
$fn$;

CREATE FUNCTION p6one_hr_amendment_ged_private.storage_allowed(
 p_tenant uuid,p_document uuid,p_version uuid,p_write boolean
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE v public.document_versions; actor uuid:=auth.uid(); reservation jsonb; is_depositor boolean; is_reviewer boolean;
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL THEN RETURN false; END IF;
 v:=p6one_hr_amendment_ged_private.bound_version(p_tenant,p_document,p_version);
 IF v.id IS NULL THEN RETURN false; END IF;
 reservation:=v.metadata->'hrAmendmentReservation';
 is_depositor:=actor::text=reservation->>'depositor';
 is_reviewer:=actor::text=reservation->>'reviewer';
 IF v.status='ACTIVE' AND NOT p_write
 THEN RETURN coalesce((is_depositor OR is_reviewer)
   AND public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL)
   AND public.p6one_authorize(p_tenant,'documents','READ','document',p_document)
   AND public.p6one_authorize(p_tenant,'documents','READ','document',p_version),false); END IF;
 IF v.status<>'PENDING' OR NOT EXISTS(SELECT FROM p6one_hr_amendment_ged_private.authorized_run() g
   WHERE (g.tenant_id,g.version_id)=(p_tenant,p_version) AND g.expires_at>statement_timestamp()
     AND g.depositor::text=reservation->>'depositor' AND g.reviewer::text=reservation->>'reviewer')
 THEN RETURN false; END IF;
 IF p_write AND NOT coalesce(is_depositor,false) THEN RETURN false; END IF;
 RETURN coalesce((is_depositor OR NOT p_write AND is_reviewer)
   AND p6one_hr_amendment_ged_private.named_actor(p_tenant,p_document,p_version,actor,is_reviewer),false);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$fn$;

CREATE FUNCTION public.p6one_hr_amendment_ged_visible(p_tenant uuid,p_document uuid,p_version uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_version uuid;
BEGIN
 SELECT v.id INTO v_version FROM public.document_versions v
 WHERE v.organization_id=p_tenant AND v.document_id=p_document
   AND (p_version IS NULL OR v.id=p_version) AND v.metadata->>'source'='P6ONE_HR_CONTRACT_AMENDMENT';
 RETURN v_version IS NOT NULL AND p6one_hr_amendment_ged_private.storage_allowed(p_tenant,p_document,v_version,false);
END
$body$;
ALTER FUNCTION public.p6one_hr_amendment_ged_visible(uuid,uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_amendment_ged_visible(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_amendment_ged_visible(uuid,uuid,uuid) TO authenticated;

CREATE POLICY rh_amendment_catalogue_read ON public.platform_document_catalog AS RESTRICTIVE FOR SELECT TO authenticated
 USING(phase IS DISTINCT FROM 'contract-amendment' OR public.p6one_hr_amendment_ged_visible(organization_id,id));
CREATE POLICY rh_amendment_catalogue_no_insert ON public.platform_document_catalog AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(phase IS DISTINCT FROM 'contract-amendment');
CREATE POLICY rh_amendment_catalogue_no_update ON public.platform_document_catalog AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(phase IS DISTINCT FROM 'contract-amendment') WITH CHECK(phase IS DISTINCT FROM 'contract-amendment');
CREATE POLICY rh_amendment_catalogue_no_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING(phase IS DISTINCT FROM 'contract-amendment');

CREATE POLICY rh_amendment_version_read ON public.document_versions AS RESTRICTIVE FOR SELECT TO authenticated
 USING(metadata->>'source' IS DISTINCT FROM 'P6ONE_HR_CONTRACT_AMENDMENT' OR public.p6one_hr_amendment_ged_visible(organization_id,document_id,id));
CREATE POLICY rh_amendment_version_no_insert ON public.document_versions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(metadata->>'source' IS DISTINCT FROM 'P6ONE_HR_CONTRACT_AMENDMENT');
CREATE POLICY rh_amendment_version_no_update ON public.document_versions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(metadata->>'source' IS DISTINCT FROM 'P6ONE_HR_CONTRACT_AMENDMENT') WITH CHECK(metadata->>'source' IS DISTINCT FROM 'P6ONE_HR_CONTRACT_AMENDMENT');
CREATE POLICY rh_amendment_version_no_delete ON public.document_versions AS RESTRICTIVE FOR DELETE TO authenticated
 USING(metadata->>'source' IS DISTINCT FROM 'P6ONE_HR_CONTRACT_AMENDMENT');

-- Existing upload owner binding, active membership, catalogue export and explicit export veto stay authoritative.
DO $bridge$
DECLARE definition text; revised text;
BEGIN
 definition:=pg_get_functiondef('p6one_demo_ged.object_allowed(text,boolean)'::regprocedure);
 revised:=replace(definition,'  version_id := parts[3]::uuid;',
  $branch$  IF cardinality(parts)=4 AND parts[4]='contract-amendment.pdf' THEN
    RETURN p6one_hr_amendment_ged_private.storage_allowed(tenant,document,parts[3]::uuid,p_write);
  END IF;
  version_id := parts[3]::uuid;$branch$);
 IF revised=definition THEN RAISE EXCEPTION 'SIRH_AMENDMENT_GED_STORAGE_ANCHOR_MISMATCH'; END IF;
 EXECUTE revised;
END
$bridge$;

CREATE FUNCTION public.p6one_hr_amendment_ged_command(
 p_tenant uuid,p_version uuid,p_action text,p_input jsonb DEFAULT NULL,p_etag text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 g record; v public.document_versions; contract public.hr_employee_contracts; file storage.objects;
 actor uuid:=auth.uid(); terms jsonb; reservation jsonb; v_document uuid; path text; etag text;
 effective date; activity numeric; recorded_at timestamptz;
BEGIN
 IF actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  OR p_action IS NULL OR p_action NOT IN('reserve','inspect','approve','reject')
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM p6one_hr_amendment_ged_private.authorized_run()
 WHERE (tenant_id,version_id)=(p_tenant,p_version) AND expires_at>statement_timestamp()
   AND depositor IS NOT NULL AND reviewer IS NOT NULL AND depositor<>reviewer;
 IF NOT FOUND OR g.employee_id IS NULL OR g.contract_id IS NULL OR
   actor IS DISTINCT FROM (CASE WHEN p_action='reserve' THEN g.depositor ELSE g.reviewer END)
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_CLOSED_OR_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('hr-amendment-ged:'||p_tenant||':'||p_version,0));
 SELECT * INTO contract FROM public.hr_employee_contracts c WHERE c.organization_id=p_tenant AND c.employee_id=g.employee_id
   AND c.id=g.contract_id AND c.is_active AND c.is_primary AND c.status IN ('active','signed') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_STALE_CONTRACT' USING ERRCODE='PT409'; END IF;
 SELECT * INTO v FROM public.document_versions r WHERE (r.organization_id,r.id)=(p_tenant,p_version) FOR UPDATE;

 IF p_action='reserve' THEN
  IF NOT coalesce(public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin'),false)
   OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
  THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;
  IF p_etag IS NOT NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR octet_length(p_input::text)>6000
   OR EXISTS(SELECT FROM jsonb_object_keys(p_input) k WHERE k NOT IN ('effectiveOn','activityRate','days','contractUpdatedAt'))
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

  IF v.id IS NOT NULL THEN
   IF (p6one_hr_amendment_ged_private.bound_version(p_tenant,v.document_id,v.id)).id IS NULL
    OR v.metadata->'hrContractAmendment' IS DISTINCT FROM terms
    OR v.metadata#>>'{hrAmendmentReservation,depositor}' IS DISTINCT FROM actor::text
    OR v.metadata#>>'{hrAmendmentReservation,reviewer}' IS DISTINCT FROM g.reviewer::text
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
  OR reservation->>'depositor' IS DISTINCT FROM g.depositor::text OR reservation->>'reviewer' IS DISTINCT FROM actor::text
  OR (reservation->>'contractUpdatedAt')::timestamptz IS DISTINCT FROM contract.updated_at
  OR p6one_hr_amendment_ged_private.named_actor(p_tenant,v_document,p_version,actor,true) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_AMENDMENT_GED_DENIED' USING ERRCODE='42501'; END IF;

 path:=p_tenant||'/'||v_document||'/'||p_version||'/contract-amendment.pdf';
 IF v.status='REJECTED' THEN
  IF p_action='inspect' OR p_action='reject' AND p_etag=v.metadata#>>'{hrAmendmentDecision,etag}'
  THEN RETURN jsonb_build_object('documentId',v_document,'versionId',p_version,'state','REJECTED','terms',terms); END IF;
  RAISE EXCEPTION 'RH_AMENDMENT_GED_CONFLICT' USING ERRCODE='PT409';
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
$body$;
ALTER FUNCTION public.p6one_hr_amendment_ged_command(uuid,uuid,text,jsonb,text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_amendment_ged_command(uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_amendment_ged_command(uuid,uuid,text,jsonb,text) TO authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_hr_amendment_ged_private FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
