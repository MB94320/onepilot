BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6one_finance_project_cost_sources(uuid,uuid,date) FROM authenticated;
COMMIT;
