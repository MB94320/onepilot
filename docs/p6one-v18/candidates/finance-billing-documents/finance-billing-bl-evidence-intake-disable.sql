-- Disable reservation and private upload without removing documents or opening existing protections.
BEGIN;
DROP POLICY p6one_bl_evidence_intake_insert ON storage.objects;
-- Stop reserved uploads via any previously existing permissive Storage INSERT policy too.
ALTER POLICY p6one_bl_evidence_intake_exact_insert ON storage.objects TO authenticated
 WITH CHECK (bucket_id<>'p6one-demo360-private' OR p6one_billing_drafts.bl_evidence_intake_unmanaged(NULL,name));
REVOKE EXECUTE ON FUNCTION public.p6one_billing_document_prepare_bl_evidence_intake(uuid,text,uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_billing_drafts.prepare_bl_evidence_intake(uuid,text,uuid) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
