BEGIN;
DROP FUNCTION public.p6one_finance_closure_review(uuid,text,date,integer,jsonb);
DROP FUNCTION p6one_finance_closure.management_checklist(uuid,text,date,integer,jsonb);
DROP FUNCTION p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid);
DROP TRIGGER carry_management_checklist ON p6one_finance_closure.revisions;
DROP FUNCTION p6one_finance_closure.carry_checklist();
-- Keep the checklist column and every written revision as historical records.
COMMIT;
