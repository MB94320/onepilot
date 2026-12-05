BEGIN;
-- Retain all reserved and approved documents, audit events and billing records.
DO $preflight$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)')
   AND md5(prosrc)='746d8b59e11d4ffed9c8f1cd76c4e0ee')
 OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_billing_drafts.bl_evidence_review_sources(uuid,text)')
   AND md5(prosrc)='aa2bfdefebfa43ae5672ed7985d351f3')
 THEN RAISE EXCEPTION 'BILLING_BL_OBJECT_REVIEW_ROLLBACK_CONTRACT_CHANGED'; END IF;
END
$preflight$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.read_accepted_bl_source(p_tenant uuid,p_reference text,p_approve boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE
 v_snapshot jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_reference IS NULL OR NOT p6one_billing_drafts.valid_official_reference(p_reference,'bl')
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
   OR (CASE WHEN p_approve THEN
       public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
       AND p6one_billing_drafts.billing_action_allowed(p_tenant,'approve') IS TRUE
      ELSE p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE END) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT frozen.snapshot || jsonb_build_object('issuedAt',receipt.issued_at) INTO v_snapshot
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl';
 IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) AND NOT EXISTS (
   SELECT FROM p6one_billing_drafts.issued_references receipt
   WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl'
     AND p6one_billing_drafts.billing_objects_allowed(p_tenant,receipt.draft_id,CASE WHEN p_approve THEN 'APPROVE' ELSE 'READ' END)
 ) THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 IF NOT EXISTS (SELECT FROM public.external_organizations party
   WHERE party.organization_id=p_tenant AND party.id=(v_snapshot->>'clientId')::uuid
     AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') item
     CROSS JOIN LATERAL (VALUES(coalesce(item->>'projectId',v_snapshot->>'projectId'))) project(id)
     WHERE project.id IS NOT NULL AND (
       public.p6one_authorize(p_tenant,'projects','READ','project',project.id::uuid) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'finance','READ','project',project.id::uuid) IS NOT TRUE
       OR (p_approve AND public.p6one_authorize(p_tenant,'finance','APPROVE','project',project.id::uuid) IS NOT TRUE)))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') line
       WHERE line ? 'orderId' AND public.p6one_authorize(p_tenant,'commerce','READ','contract',(line->>'orderId')::uuid) IS NOT TRUE)
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_snapshot;
END
$body$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.bl_evidence_review_sources(p_tenant uuid,p_reference text)
RETURNS TABLE(document_id uuid,version_id uuid,object_id uuid,uploaded_at timestamptz,path text)
LANGUAGE plpgsql SET search_path=pg_catalog AS $sources$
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
DROP FUNCTION p6one_billing_drafts.read_accepted_bl_source_impl(uuid,text,boolean,boolean);
DROP FUNCTION p6one_billing_drafts.review_object_allowed(uuid,uuid);
COMMIT;
