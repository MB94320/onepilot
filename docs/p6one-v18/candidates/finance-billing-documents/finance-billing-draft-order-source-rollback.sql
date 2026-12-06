-- Restore the previous billing read surface without changing source documents.
BEGIN;
DROP FUNCTION public.p6one_billing_document_order_source(uuid,uuid,text,uuid);
DROP FUNCTION p6one_billing_drafts.read_order_source(uuid,uuid,text,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
