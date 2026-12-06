-- Suspension without loss of recorded receipts, invoice snapshots or counter state.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_billing_invoice_register(uuid,text,uuid,uuid,date,date,integer,text,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,numeric,date,text,uuid) FROM authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
