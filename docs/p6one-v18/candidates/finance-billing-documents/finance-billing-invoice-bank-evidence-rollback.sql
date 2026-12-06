-- Disable only the invoice-specific entry point. Keep existing private
-- evidence, its review, SHA, and the historical period workflow.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_finance_invoice_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
