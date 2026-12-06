BEGIN;
-- Keep the shared GED guard and approved files. A missing outgoing entry point also closes pending uploads.
DROP FUNCTION public.p6one_finance_expense_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean);
NOTIFY pgrst,'reload schema';
COMMIT;
