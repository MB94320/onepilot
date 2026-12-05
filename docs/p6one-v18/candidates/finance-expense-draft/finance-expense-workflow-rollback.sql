BEGIN;
DROP FUNCTION public.p6one_finance_expense_workflow_list(uuid,date,uuid);
DROP FUNCTION public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text);
DROP FUNCTION p6one_finance_expense.workflow_manager_allowed(uuid);
-- Preserve accounting transitions, audits and idempotency receipts.
COMMIT;
