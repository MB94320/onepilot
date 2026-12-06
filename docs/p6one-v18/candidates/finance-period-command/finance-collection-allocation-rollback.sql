-- Disable the command. Allocations, cumulative accounting amounts and audit events remain durable.
BEGIN;
DROP FUNCTION public.p6one_finance_collection_dso(uuid,uuid[]);
DROP FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,text,uuid,timestamptz,numeric,date,text,uuid);
COMMIT;
