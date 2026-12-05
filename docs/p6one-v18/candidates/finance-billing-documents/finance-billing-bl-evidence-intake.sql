-- Reservation + private insert only. No approval or attestation is created.
BEGIN;
SET LOCAL search_path=pg_catalog;

DO $check$
BEGIN
 IF to_regprocedure('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)') IS NULL
 OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='p6one-demo360-private' AND public IS FALSE)
 OR NOT EXISTS (SELECT FROM public.canonical_status_registry WHERE status_key='PENDING')
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('storage.objects'::regclass,'public.platform_document_catalog'::regclass,
   'public.document_versions'::regclass) AND relrowsecurity IS NOT TRUE)
 THEN RAISE EXCEPTION 'BL_EVIDENCE_INTAKE_PREREQUISITES'; END IF;
END
$check$;

CREATE TABLE p6one_billing_drafts.bl_evidence_intakes (
 organization_id uuid NOT NULL,
 bl_reference text NOT NULL,
 client_request uuid NOT NULL,
 reserved_by uuid NOT NULL REFERENCES auth.users(id),
 document_id uuid NOT NULL UNIQUE,
 version_id uuid NOT NULL UNIQUE,
 path text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY (organization_id,reserved_by,client_request),
 FOREIGN KEY (organization_id,bl_reference) REFERENCES p6one_billing_drafts.issued_references(organization_id,reference)
);
ALTER TABLE p6one_billing_drafts.bl_evidence_intakes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.bl_evidence_intakes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.prepare_bl_evidence_intake(p_tenant uuid,p_reference text,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $prepare$
DECLARE
 v_actor uuid:=auth.uid();
 v_bl uuid;
 v_doc uuid;
 v_version uuid;
 v_intake p6one_billing_drafts.bl_evidence_intakes%ROWTYPE;
BEGIN
 IF p_request IS NULL THEN RAISE EXCEPTION 'BL_EVIDENCE_INTAKE_INVALID' USING ERRCODE='22023'; END IF;
 IF (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
 OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_EVIDENCE_INTAKE_DENIED' USING ERRCODE='42501'; END IF;
 v_bl:=(p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,false)->>'id')::uuid;
 PERFORM pg_advisory_xact_lock(hashtextextended(concat('bl-evidence-intake:',p_tenant,':',v_actor,':',p_request),0));
 SELECT * INTO v_intake FROM p6one_billing_drafts.bl_evidence_intakes
 WHERE organization_id=p_tenant AND reserved_by=v_actor AND client_request=p_request;
 IF FOUND THEN
   IF v_intake.bl_reference IS DISTINCT FROM p_reference OR v_intake.expires_at<=clock_timestamp()
   THEN RAISE EXCEPTION 'BL_EVIDENCE_INTAKE_CONFLICT' USING ERRCODE='PT409'; END IF;
 ELSE
   v_doc:=gen_random_uuid();
   v_version:=gen_random_uuid();
   INSERT INTO p6one_billing_drafts.bl_evidence_intakes
    (organization_id,bl_reference,client_request,reserved_by,document_id,version_id,path,expires_at)
   VALUES(p_tenant,p_reference,p_request,v_actor,v_doc,v_version,
    concat(p_tenant,'/',v_doc,'/',v_version,'/acceptance-proof.pdf'),clock_timestamp()+interval '1 hour')
   RETURNING * INTO v_intake;
   INSERT INTO public.platform_document_catalog
    (id,organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference)
   VALUES(v_doc,p_tenant,'RECEPTION-'||p_reference||'-'||v_doc::text,'Acceptation client '||p_reference,
    'finance','delivery','bl_client_acceptance','PDF','1','draft',v_bl::text);
   INSERT INTO public.document_versions (id,organization_id,document_id,version_number,metadata,classification,status)
   VALUES(v_version,p_tenant,v_doc,1,
    jsonb_build_object('privateFileReference','storage://p6one-demo360-private/'||v_intake.path),
    'INTERNAL','PENDING');
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(v_actor,p_tenant,'billing_bl.prepare_evidence_intake','document',v_doc,'success',
     jsonb_build_object('reference',p_reference,'versionId',v_version,'expiresAt',v_intake.expires_at));
 END IF;
 RETURN jsonb_build_object('documentId',v_intake.document_id,'versionId',v_intake.version_id,
   'bucket','p6one-demo360-private','path',v_intake.path,'expiresAt',v_intake.expires_at,
   'status',CASE WHEN EXISTS (SELECT FROM storage.objects
     WHERE bucket_id='p6one-demo360-private' AND name=v_intake.path AND owner_id::text=v_actor::text)
     THEN 'uploaded_unverified' ELSE 'reserved' END);
END
$prepare$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.prepare_bl_evidence_intake(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.prepare_bl_evidence_intake(uuid,text,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_prepare_bl_evidence_intake(p_tenant uuid,p_reference text,p_request uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_billing_drafts.prepare_bl_evidence_intake(p_tenant,p_reference,p_request)
$route$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_prepare_bl_evidence_intake(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_prepare_bl_evidence_intake(uuid,text,uuid) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_intake_object(p_bucket text,p_path text,p_owner text,p_mode text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $object$
DECLARE
 v_intake p6one_billing_drafts.bl_evidence_intakes%ROWTYPE;
BEGIN
 IF p_bucket IS DISTINCT FROM 'p6one-demo360-private' OR p_path IS NULL THEN RETURN p_mode='protect'; END IF;
 SELECT * INTO v_intake FROM p6one_billing_drafts.bl_evidence_intakes WHERE path=p_path;
 IF NOT FOUND THEN RETURN p_mode='protect'; END IF;
 IF p_mode NOT IN ('protect','insert') OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
    OR auth.uid() IS DISTINCT FROM v_intake.reserved_by
    OR p_owner IS DISTINCT FROM v_intake.reserved_by::text OR v_intake.expires_at<=clock_timestamp()
    OR public.p6one_authorize(v_intake.organization_id,'documents','WRITE','tenant',NULL) IS NOT TRUE
    OR public.p6one_authorize(v_intake.organization_id,'documents','WRITE','document',v_intake.document_id) IS NOT TRUE
    OR public.p6one_authorize(v_intake.organization_id,'documents','WRITE','document',v_intake.version_id) IS NOT TRUE
    OR NOT EXISTS (SELECT FROM storage.buckets WHERE id=p_bucket AND public IS FALSE)
    OR NOT EXISTS (
      SELECT FROM public.platform_document_catalog d JOIN public.document_versions v
        ON v.document_id=d.id AND v.organization_id=d.organization_id
      WHERE d.organization_id=v_intake.organization_id AND d.id=v_intake.document_id AND v.id=v_intake.version_id
        AND d.status='draft' AND d.archived_at IS NULL AND v.status='PENDING'
        AND v.metadata->>'privateFileReference'='storage://'||p_bucket||'/'||p_path)
 THEN RETURN false; END IF;
 PERFORM p6one_billing_drafts.read_accepted_bl_source(v_intake.organization_id,v_intake.bl_reference,false);
 RETURN true;
EXCEPTION WHEN insufficient_privilege OR no_data_found THEN RETURN false;
END
$object$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_evidence_intake_object(text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_evidence_intake_object(text,text,text,text) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_intake_unmanaged(p_document uuid,p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $managed$
 SELECT NOT EXISTS (SELECT FROM p6one_billing_drafts.bl_evidence_intakes
   WHERE document_id=p_document OR path=p_path)
$managed$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_evidence_intake_unmanaged(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_evidence_intake_unmanaged(uuid,text) TO authenticated;

CREATE POLICY p6one_bl_evidence_intake_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (p6one_billing_drafts.bl_evidence_intake_object(bucket_id,name,owner_id::text,'insert'));
CREATE POLICY p6one_bl_evidence_intake_exact_insert ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (p6one_billing_drafts.bl_evidence_intake_object(bucket_id,name,owner_id::text,'protect'));
CREATE POLICY p6one_bl_evidence_intake_no_overwrite ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_billing_drafts.bl_evidence_intake_unmanaged(NULL,name))
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR p6one_billing_drafts.bl_evidence_intake_unmanaged(NULL,name));
CREATE POLICY p6one_bl_evidence_intake_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING (bucket_id<>'p6one-demo360-private' OR p6one_billing_drafts.bl_evidence_intake_unmanaged(NULL,name));

-- Leave all other catalogues and versions alone. Pending rows require a dedicated approval.
CREATE POLICY p6one_bl_intake_catalog_no_update ON public.platform_document_catalog AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (p6one_billing_drafts.bl_evidence_intake_unmanaged(id,NULL))
 WITH CHECK (p6one_billing_drafts.bl_evidence_intake_unmanaged(id,NULL));
CREATE POLICY p6one_bl_intake_catalog_no_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_billing_drafts.bl_evidence_intake_unmanaged(id,NULL));
CREATE POLICY p6one_bl_intake_version_no_insert ON public.document_versions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (p6one_billing_drafts.bl_evidence_intake_unmanaged(document_id,NULL));
CREATE POLICY p6one_bl_intake_version_no_update ON public.document_versions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (p6one_billing_drafts.bl_evidence_intake_unmanaged(document_id,NULL))
 WITH CHECK (p6one_billing_drafts.bl_evidence_intake_unmanaged(document_id,NULL));
CREATE POLICY p6one_bl_intake_version_no_delete ON public.document_versions AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_billing_drafts.bl_evidence_intake_unmanaged(document_id,NULL));
NOTIFY pgrst,'reload schema';
COMMIT;
