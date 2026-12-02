-- Removes only the candidate read surface and its index. All data retained.
BEGIN;
DROP FUNCTION public.p6one_billing_document_register(uuid,text,uuid,integer);
DROP FUNCTION p6one_billing_drafts.read_register(uuid,text,uuid,integer);
DROP INDEX public.p6one_billing_drafts_register_seek;
COMMIT;
