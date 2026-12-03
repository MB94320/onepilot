-- Remove only the new read surface. Issued documents and grants are retained.
BEGIN;
DROP FUNCTION public.p6one_billing_document_supervision_register(uuid,text,uuid,integer);
DROP FUNCTION p6one_billing_drafts.read_supervision_register(uuid,text,uuid,integer);
DROP FUNCTION p6one_billing_drafts.supervision_document_allowed(uuid,uuid,jsonb,boolean);
COMMIT;
