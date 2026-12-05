BEGIN;

-- Disable the command. Keep drafts, canonical audit, exact scope and request
-- receipts. The catalogue scope may already be used by authorized assignments.
REVOKE EXECUTE ON FUNCTION public.p6one_finance_expense_draft(uuid,date,text,uuid,timestamptz,uuid,boolean,jsonb)
 FROM authenticated;

COMMIT;