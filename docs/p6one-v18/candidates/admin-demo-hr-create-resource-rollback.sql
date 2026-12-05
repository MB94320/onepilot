-- Restore the sole historic public contract. Keep business rows, audit and idempotence receipts.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text);
NOTIFY pgrst,'reload schema';
COMMIT;
