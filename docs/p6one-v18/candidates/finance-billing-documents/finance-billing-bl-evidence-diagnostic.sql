-- Diagnostic only; the existing acceptance command remains authoritative.
BEGIN;
SET LOCAL search_path=pg_catalog;

DO $check$
BEGIN
 IF to_regprocedure('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)') IS NULL
 OR to_regprocedure('p6one_billing_drafts.bl_evidence_binding(uuid,uuid,uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'BL_EVIDENCE_DIAGNOSTIC_DEPENDENCY'; END IF;
END
$check$;

CREATE FUNCTION p6one_billing_drafts.bl_evidence_diagnostic(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $diagnostic$
DECLARE
 v_bl uuid;
 v_status text;
BEGIN
 IF (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
 OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_EVIDENCE_INTAKE_DENIED' USING ERRCODE='42501'; END IF;
 v_bl:=(p6one_billing_drafts.read_accepted_bl_source(p_tenant,p_reference,false)->>'id')::uuid;
 WITH documents AS MATERIALIZED (
   SELECT id,status,file_format FROM public.platform_document_catalog d
   WHERE d.organization_id=p_tenant AND d.module_key='finance' AND d.category='bl_client_acceptance'
     AND d.source_reference=v_bl::text AND d.archived_at IS NULL
     AND public.p6one_authorize(p_tenant,'documents','READ','document',d.id) IS TRUE
   ORDER BY d.id LIMIT 101
 ), versions AS MATERIALIZED (
   SELECT d.id AS document_id,v.id AS version_id,
     d.status='approved' AND v.status='ACTIVE' AS approved,
     upper(d.file_format)='PDF' AS pdf
   FROM documents d JOIN public.document_versions v ON v.document_id=d.id AND v.organization_id=p_tenant
   WHERE public.p6one_authorize(p_tenant,'documents','READ','document',v.id) IS TRUE
   ORDER BY v.id LIMIT 101
 )
 SELECT CASE
   WHEN (SELECT count(*) FROM documents)>100 OR (SELECT count(*) FROM versions)>100 THEN 'scope_too_wide'
   WHEN NOT EXISTS (SELECT FROM documents) THEN 'document_unavailable'
   WHEN NOT EXISTS (SELECT FROM versions) THEN 'version_unavailable'
   WHEN NOT EXISTS (SELECT FROM versions WHERE approved) THEN 'review_required'
   WHEN EXISTS (SELECT FROM versions WHERE approved AND pdf
       AND p6one_billing_drafts.bl_evidence_binding(p_tenant,v_bl,document_id,version_id) IS NOT NULL) THEN 'ready_for_attestation'
   ELSE 'private_pdf_unavailable'
 END INTO STRICT v_status;

 RETURN jsonb_build_object('reference',p_reference,'status',v_status);
END
$diagnostic$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_evidence_diagnostic(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_evidence_diagnostic(uuid,text) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_evidence_diagnostic(p_tenant uuid,p_reference text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $route$
 SELECT p6one_billing_drafts.bl_evidence_diagnostic(p_tenant,p_reference)
$route$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_evidence_diagnostic(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_evidence_diagnostic(uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
