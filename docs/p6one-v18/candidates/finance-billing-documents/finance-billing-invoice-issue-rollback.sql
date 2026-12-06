-- Disable issue and retrieval while preserving issued invoices, corrections,
-- counter state, and historical relations. Reactivation must retain those rows.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_invoice(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_billing_drafts.invoice_command(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
