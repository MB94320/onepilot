-- Disable only the read-only diagnostic.
BEGIN;
DROP FUNCTION public.p6one_billing_document_bl_evidence_diagnostic(uuid,text);
DROP FUNCTION p6one_billing_drafts.bl_evidence_diagnostic(uuid,text);
NOTIFY pgrst,'reload schema';
COMMIT;
