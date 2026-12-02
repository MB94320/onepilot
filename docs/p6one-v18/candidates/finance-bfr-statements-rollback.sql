BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION p6one_finance_bfr.statement(uuid,date,text,text,integer,jsonb) FROM authenticated;
REVOKE USAGE ON SCHEMA p6one_finance_bfr FROM authenticated;
COMMIT;
