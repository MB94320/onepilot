-- Qualify after BL evidence intake. A reviewer may inspect only the exact pending PDF.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $check$
BEGIN
 IF to_regclass('p6one_billing_drafts.bl_evidence_intakes') IS NULL
 OR to_regprocedure('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)') IS NULL
 OR to_regprocedure('p6one_demo_ged.object_allowed(text,boolean)') IS NULL
 OR to_regprocedure('p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)') IS NULL
 OR NOT EXISTS (SELECT FROM public.canonical_status_registry WHERE status_key='ACTIVE')
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND cmd='SELECT' AND roles=ARRAY['authenticated'::name]
    AND policyname IN ('p6one_demo_ged_authenticated_read','p6one_demo_ged_read_only_bound')
    AND ((policyname='p6one_demo_ged_authenticated_read' AND permissive='PERMISSIVE'
       AND qual=$qual$((bucket_id = 'p6one-demo360-private'::text) AND p6one_demo_ged.object_allowed(name, false))$qual$)
      OR (policyname='p6one_demo_ged_read_only_bound' AND permissive='RESTRICTIVE'
       AND qual=$qual$((bucket_id <> 'p6one-demo360-private'::text) OR p6one_demo_ged.object_allowed(name, false))$qual$)))<>2
 OR EXISTS (SELECT FROM pg_class WHERE oid IN ('storage.objects'::regclass,'public.platform_document_catalog'::regclass,
    'public.document_versions'::regclass) AND relrowsecurity IS NOT TRUE)
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_PREREQUISITES'; END IF;
END
$check$;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_review_sources(p_tenant uuid,p_reference text)
RETURNS TABLE(document_id uuid,version_id uuid,object_id uuid,uploaded_at timestamptz,path text)
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $sources$
DECLARE
 v_actor uuid:=auth.uid();
 v_bl uuid;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF v_actor IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
 OR public.p6one_authorize(p_tenant,'documents','APPROVE','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_DENIED' USING ERRCODE='42501'; END IF;
 v_bl:=(p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,false)->>'id')::uuid;
 RETURN QUERY
 SELECT d.id,v.id,f.id,f.updated_at,i.path
 FROM p6one_billing_drafts.bl_evidence_intakes i
 JOIN public.platform_document_catalog d ON d.organization_id=i.organization_id AND d.id=i.document_id
 JOIN public.document_versions v ON v.organization_id=i.organization_id AND v.document_id=d.id AND v.id=i.version_id
 JOIN storage.objects f ON f.bucket_id='p6one-demo360-private' AND f.name=i.path AND f.owner_id::text=i.reserved_by::text
 JOIN storage.buckets b ON b.id=f.bucket_id AND b.public IS FALSE
 WHERE i.organization_id=p_tenant AND i.bl_reference=p_reference AND i.reserved_by<>v_actor
   AND d.status='draft' AND v.status='PENDING' AND d.archived_at IS NULL
   AND p6one_demo_ged.managed_version_veto(p_tenant,v.id,v_actor) IS FALSE
   AND d.module_key='finance' AND d.category='bl_client_acceptance' AND d.source_reference=v_bl::text AND d.file_format='PDF'
   AND v.classification='INTERNAL' AND v.metadata->>'privateFileReference'='storage://'||f.bucket_id||'/'||i.path
   AND f.metadata->>'mimetype'='application/pdf'
   AND CASE WHEN f.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (f.metadata->>'size')::integer BETWEEN 8 AND 10485760 ELSE false END
   AND public.p6one_authorize(p_tenant,'documents','READ','document',d.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','APPROVE','document',d.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','READ','document',v.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','APPROVE','document',v.id) IS TRUE;
END
$sources$;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_pending_read(p_name text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $storage$
DECLARE i p6one_billing_drafts.bl_evidence_intakes%ROWTYPE;
BEGIN
 IF p_name IS NULL OR p_name NOT LIKE '%/acceptance-proof.pdf' THEN RETURN false; END IF;
 SELECT * INTO i FROM p6one_billing_drafts.bl_evidence_intakes WHERE path=p_name;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN EXISTS (SELECT FROM p6one_billing_drafts.bl_evidence_review_sources(i.organization_id,i.bl_reference) r WHERE r.path=p_name);
EXCEPTION WHEN insufficient_privilege OR no_data_found THEN RETURN false;
END
$storage$;

-- Both existing policies must accept the proof; their previous predicates remain authoritative for all other files.
ALTER POLICY p6one_demo_ged_authenticated_read ON storage.objects
 USING (bucket_id='p6one-demo360-private' AND (p6one_demo_ged.object_allowed(name,false)
   OR p6one_billing_drafts.bl_evidence_pending_read(name)));
ALTER POLICY p6one_demo_ged_read_only_bound ON storage.objects
 USING (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,false)
   OR p6one_billing_drafts.bl_evidence_pending_read(name));

CREATE FUNCTION public.p6one_billing_document_bl_evidence_reviews(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $review$
DECLARE v_reviews jsonb;
BEGIN
 SELECT coalesce(jsonb_agg(jsonb_build_object('documentId',document_id,'versionId',version_id,
   'objectId',object_id,'uploadedAt',uploaded_at,'path',path) ORDER BY uploaded_at DESC,version_id),'[]'::jsonb)
 INTO v_reviews FROM (
   SELECT * FROM p6one_billing_drafts.bl_evidence_review_sources(p_tenant,p_reference)
   ORDER BY uploaded_at DESC,version_id LIMIT 101
 ) candidates;
 IF jsonb_array_length(v_reviews)>100 THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_SCOPE_TOO_WIDE' USING ERRCODE='PT409'; END IF;
 RETURN jsonb_build_object('reference',p_reference,'reviews',v_reviews);
END
$review$;

CREATE FUNCTION public.p6one_billing_document_approve_bl_evidence(
 p_tenant uuid,p_reference text,p_document uuid,p_version uuid,p_object uuid,p_uploaded_at timestamptz
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $approve$
DECLARE v_chosen record; v_audit bigint;
BEGIN
 IF p_document IS NULL OR p_version IS NULL OR p_object IS NULL OR p_uploaded_at IS NULL
 THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_INVALID' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_chosen FROM p6one_billing_drafts.bl_evidence_review_sources(p_tenant,p_reference)
  WHERE document_id=p_document AND version_id=p_version AND object_id=p_object AND uploaded_at=p_uploaded_at;
 IF NOT FOUND THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_CHANGED' USING ERRCODE='PT409'; END IF;
 PERFORM FROM public.platform_document_catalog d
 JOIN public.document_versions v ON v.organization_id=d.organization_id AND v.document_id=d.id
 JOIN storage.objects f ON f.bucket_id='p6one-demo360-private' AND f.name=v_chosen.path
 WHERE d.organization_id=p_tenant AND d.id=p_document AND v.id=p_version AND f.id=p_object
 FOR UPDATE OF d,v,f;
 IF NOT FOUND OR NOT EXISTS (
   SELECT FROM p6one_billing_drafts.bl_evidence_review_sources(p_tenant,p_reference)
   WHERE document_id=p_document AND version_id=p_version AND object_id=p_object AND uploaded_at=v_chosen.uploaded_at
 ) THEN RAISE EXCEPTION 'BL_EVIDENCE_REVIEW_CHANGED' USING ERRCODE='PT409'; END IF;
 UPDATE public.document_versions SET status='ACTIVE' WHERE organization_id=p_tenant AND document_id=p_document AND id=p_version;
 UPDATE public.platform_document_catalog SET status='approved',updated_at=statement_timestamp() WHERE organization_id=p_tenant AND id=p_document;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'billing_bl.approve_evidence','document',p_document,'success',
  jsonb_build_object('reference',p_reference,'versionId',p_version,'objectId',p_object,'objectUpdatedAt',v_chosen.uploaded_at))
 RETURNING id INTO STRICT v_audit;
 RETURN jsonb_build_object('reference',p_reference,'documentId',p_document,'versionId',p_version,
  'objectId',p_object,'status','approved','auditId',v_audit);
END
$approve$;

REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_evidence_review_sources(uuid,text),
 p6one_billing_drafts.bl_evidence_pending_read(text),
 public.p6one_billing_document_bl_evidence_reviews(uuid,text),
 public.p6one_billing_document_approve_bl_evidence(uuid,text,uuid,uuid,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_evidence_pending_read(text),
 public.p6one_billing_document_bl_evidence_reviews(uuid,text),
 public.p6one_billing_document_approve_bl_evidence(uuid,text,uuid,uuid,uuid,timestamptz) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
