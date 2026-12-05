-- Close pending review access while preserving every approval, its proof and audit.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
ALTER POLICY p6one_demo_ged_authenticated_read ON storage.objects
 USING (bucket_id='p6one-demo360-private' AND p6one_demo_ged.object_allowed(name,false));
ALTER POLICY p6one_demo_ged_read_only_bound ON storage.objects
 USING (bucket_id<>'p6one-demo360-private' OR p6one_demo_ged.object_allowed(name,false));
DROP FUNCTION public.p6one_billing_document_approve_bl_evidence(uuid,text,uuid,uuid,uuid,timestamptz);
DROP FUNCTION public.p6one_billing_document_bl_evidence_reviews(uuid,text);
DROP FUNCTION p6one_billing_drafts.bl_evidence_pending_read(text);
DROP FUNCTION p6one_billing_drafts.bl_evidence_review_sources(uuid,text);
NOTIFY pgrst,'reload schema';
COMMIT;
