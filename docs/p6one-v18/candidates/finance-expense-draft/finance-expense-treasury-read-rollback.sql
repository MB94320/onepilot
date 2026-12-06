-- Rollback of the projection only. Reimbursement records and audits remain available in Notes de frais.
BEGIN;
DROP FUNCTION public.p6one_finance_treasury_reimbursements(uuid,date,date);
COMMIT;
