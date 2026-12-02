-- V4.1 rollback preserves project and organisation revisions and audit records.
-- Revoke active temporary batches and close the operator window before restoring
-- the original organisation endpoint.
BEGIN;
SET LOCAL search_path=pg_catalog;
DO $guard$
BEGIN
 IF to_regclass('p6one_demo_finance_recipe.activation_window') IS NOT NULL THEN
   LOCK TABLE p6one_demo_finance_recipe.activation_window IN ACCESS EXCLUSIVE MODE;
   IF EXISTS (SELECT FROM p6one_demo_finance_recipe.activation_window WHERE ends_at>clock_timestamp())
     OR EXISTS (SELECT FROM p6one_demo_finance_recipe.grant_batches
       WHERE revoked_at IS NULL AND ends_at>clock_timestamp()) THEN
     RAISE EXCEPTION 'FINANCE_PROJECT_REVIEW_ROLLBACK_REQUIRES_CLOSED_RECIPE' USING ERRCODE='55000';
   END IF;
 END IF;
END
$guard$;

REVOKE EXECUTE ON FUNCTION public.p6one_finance_project_review(uuid,uuid,date,text,integer,text,text,date,text),
  p6one_finance_closure.project_review(uuid,uuid,date,text,integer,text,text,date,text),
  p6one_finance_closure.organization_review(uuid,text,date,text,integer,text,text,date,text) FROM authenticated;
GRANT EXECUTE ON FUNCTION p6one_finance_closure.review(uuid,text,date,text,integer,text,text,date,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.p6one_finance_closure_review(
  p_tenant uuid, p_kind text, p_period date, p_action text, p_expected_revision integer DEFAULT NULL,
  p_status text DEFAULT NULL, p_assignment text DEFAULT NULL, p_due_date date DEFAULT NULL, p_memo text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
  SELECT p6one_finance_closure.review(p_tenant,p_kind,p_period,p_action,p_expected_revision,
    p_status,p_assignment,p_due_date,p_memo);
$body$;
COMMIT;
