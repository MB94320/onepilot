-- Roll back the period routing after the recipe operator and billing wrappers
-- have been disabled and their active/scheduled batches revoked.
BEGIN;
DO $rollback$
DECLARE
 v_public regprocedure:=to_regprocedure('public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)');
 v_def text;
 v_guard constant text:='p6one_finance_period.demo_recipe_period_command(';
BEGIN
 IF p6one_finance_period.demo_recipe_period_route_guarded() IS NOT TRUE
   OR p6one_finance_period.demo_recipe_period_table_guarded() IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_FORWARDER_CHANGED';
 END IF;
 IF EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.module_key='finance' AND g.effect='allow' AND g.status='active'
     AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     AND starts_with(g.justification,'Temporary DEMO Finance recipe ')
 ) THEN RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_REVOKE_FIRST' USING ERRCODE='42501'; END IF;
 IF to_regclass('p6one_demo_finance_recipe.grant_batches') IS NOT NULL THEN
   IF EXISTS (
     SELECT FROM p6one_demo_finance_recipe.grant_batches b
     WHERE b.revoked_at IS NULL AND b.ends_at>statement_timestamp()
   ) THEN RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_REVOKE_FIRST' USING ERRCODE='42501'; END IF;
 END IF;
 v_def:=pg_get_functiondef(v_public);
 IF (length(v_def)-length(replace(v_def,v_guard,'')))<>length(v_guard)
 THEN RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_FORWARDER_CHANGED'; END IF;
 EXECUTE replace(v_def,v_guard,'p6one_finance_period.command(');
END
$rollback$;
GRANT EXECUTE ON FUNCTION p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz) TO authenticated;
REVOKE EXECUTE ON FUNCTION p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)
 FROM authenticated, service_role;
DROP POLICY p6one_demo_recipe_period_insert_guard ON public.project_financial_periods;
DROP POLICY p6one_demo_recipe_period_update_guard ON public.project_financial_periods;
DROP POLICY p6one_demo_recipe_period_delete_guard ON public.project_financial_periods;
REVOKE EXECUTE ON FUNCTION p6one_finance_period.demo_recipe_period_table_write_allowed(uuid) FROM authenticated;
COMMIT;
