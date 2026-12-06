BEGIN;
-- Disable new commands and pending uploads without weakening existing document protection.
DROP FUNCTION public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean);
COMMIT;
