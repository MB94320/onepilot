-- Close further lifecycle commands. Preserve all attestations, cancellations,
-- balance releases and archived versions because they are historical facts.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_document_lifecycle(uuid,uuid,text,uuid,text,text) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
