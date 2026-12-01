-- Disable the BL/BdF draft endpoints while retaining submitted drafts and their audit history.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_document_draft_save(uuid,uuid,integer,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_document_draft_get(uuid,uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_billing_drafts.save(uuid,uuid,integer,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_billing_drafts.get_draft(uuid,uuid) FROM authenticated;
COMMIT;
