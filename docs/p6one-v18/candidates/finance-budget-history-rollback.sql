BEGIN;
DROP FUNCTION public.p6one_finance_budget_version_command(uuid,uuid,text,integer,integer,date,bigint);
DROP FUNCTION p6one_finance_period.command_budget_version(uuid,uuid,text,integer,integer,date,bigint);
DROP FUNCTION public.p6one_finance_budget_history(uuid,uuid);
DROP FUNCTION p6one_finance_period.read_budget_history(uuid,uuid);
DROP FUNCTION p6one_finance_period.budget_history_actor(uuid,uuid);
COMMIT;
