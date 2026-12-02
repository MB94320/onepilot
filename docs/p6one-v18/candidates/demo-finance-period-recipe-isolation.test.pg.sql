\set ON_ERROR_STOP on
-- Run only against an empty, disposable local PostgreSQL database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_finance_period;
GRANT USAGE ON SCHEMA p6one_finance_period TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT nullif(current_setting('p6one.test_actor',true),'')::uuid $$;
\ir demo-finance-period-recipe-isolation.fixture.sql
\ir demo-finance-period-recipe-isolation.sql

BEGIN;
DO $test$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_other_tenant uuid:='10000000-0000-0000-0000-000000000002';
 v_project uuid:='10000000-0000-0000-0000-000000000071';
 v_actor uuid:='10000000-0000-0000-0000-000000000011';
 v_other_actor uuid:='10000000-0000-0000-0000-000000000012';
 v_grant uuid:='10000000-0000-0000-0000-000000000051';
 v_batch uuid:='10000000-0000-0000-0000-000000000052';
 v_period uuid:='10000000-0000-0000-0000-000000000091';
 v_second_period uuid:='10000000-0000-0000-0000-000000000092';
 v_count bigint;
 v_now timestamptz:=statement_timestamp();
BEGIN
 IF p6one_finance_period.demo_recipe_period_route_guarded() IS NOT TRUE
   OR p6one_finance_period.demo_recipe_period_table_guarded() IS NOT TRUE
   OR NOT has_function_privilege('authenticated','public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)','EXECUTE')
   OR has_function_privilege('authenticated','p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)','EXECUTE')
 THEN RAISE EXCEPTION 'Published route or private bypass not verified'; END IF;

 PERFORM set_config('p6one.test_actor',v_actor::text,true);
 INSERT INTO public.platform_access_grants VALUES(v_grant,v_tenant,v_actor,NULL,'finance','allow','active',NULL,NULL,
   v_now-interval '1 minute',v_now+interval '2 hours',ARRAY['finance.billing'],'Ordinary time-limited grant');
 IF public.p6_finance_period_command(p_organization_id=>v_tenant,p_project_id=>v_project,
   p_operation=>'create',p_period_start=>current_date,p_values=>'{"invoice":5}')#>>'{values,invoice}' IS DISTINCT FROM '5'
 THEN RAISE EXCEPTION 'Ordinary dated scope lost or public defaults changed'; END IF;

 SET LOCAL ROLE authenticated;
 INSERT INTO public.project_financial_periods VALUES (v_period,v_tenant,5),(v_second_period,v_tenant,1);
 UPDATE public.project_financial_periods SET amount=10 WHERE id=v_period;
 DELETE FROM public.project_financial_periods WHERE id=v_second_period;
 IF (SELECT amount FROM public.project_financial_periods WHERE id=v_period) IS DISTINCT FROM 10::numeric
    OR EXISTS (SELECT FROM public.project_financial_periods WHERE id=v_second_period)
 THEN RAISE EXCEPTION 'Ordinary direct write or read blocked'; END IF;
 RESET ROLE;

 UPDATE public.platform_access_grants SET justification='Temporary DEMO Finance recipe '||v_batch::text WHERE id=v_grant;
 BEGIN
   PERFORM public.p6_finance_period_command(v_tenant,v_project,'create',current_date,'{}');
   RAISE EXCEPTION 'Orphan marker allowed without registry';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 CREATE SCHEMA p6one_demo_finance_recipe;
 CREATE TABLE p6one_demo_finance_recipe.grant_batches (
   id uuid PRIMARY KEY,case_key text,organization_id uuid,user_id uuid,starts_at timestamptz,ends_at timestamptz,
   platform_ids uuid[],revoked_at timestamptz);
 INSERT INTO p6one_demo_finance_recipe.grant_batches VALUES(v_batch,'asteria-writer',v_tenant,v_actor,
   v_now-interval '1 minute',v_now+interval '2 hours',ARRAY[v_grant],NULL);
 IF p6one_finance_period.demo_recipe_grant_state(v_tenant) IS DISTINCT FROM 'active'
 THEN RAISE EXCEPTION 'Registered batch not recognised'; END IF;
 BEGIN
   PERFORM public.p6_finance_period_command(v_tenant,v_project,'create',current_date,'{}');
   RAISE EXCEPTION 'Recipe actor allowed on periods';
 EXCEPTION WHEN insufficient_privilege THEN
   IF SQLERRM<>'FINANCE_PERIOD_DEMO_RECIPE_DENIED' THEN RAISE; END IF;
 END;
 SET LOCAL ROLE authenticated;
 BEGIN
   INSERT INTO public.project_financial_periods VALUES (v_second_period,v_tenant,99);
   RAISE EXCEPTION 'Recipe actor allowed to insert a financial period';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.project_financial_periods SET amount=99 WHERE id=v_period;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 IF v_count<>0 THEN RAISE EXCEPTION 'Recipe actor allowed to update a financial period'; END IF;
 DELETE FROM public.project_financial_periods WHERE id=v_period;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 IF v_count<>0 THEN RAISE EXCEPTION 'Recipe actor allowed to delete a financial period'; END IF;
 IF (SELECT amount FROM public.project_financial_periods WHERE id=v_period) IS DISTINCT FROM 10::numeric
 THEN RAISE EXCEPTION 'Recipe actor lost ordinary read'; END IF;
 RESET ROLE;
 IF (public.p6_finance_period_command(v_other_tenant,v_project,'create',current_date,'{}')->>'id') IS DISTINCT FROM v_project::text
 THEN RAISE EXCEPTION 'Same actor another organisation lost routing'; END IF;
 PERFORM set_config('p6one.test_actor',v_other_actor::text,true);
 IF (public.p6_finance_period_command(v_tenant,v_project,'create',current_date,'{}')->>'id') IS DISTINCT FROM v_project::text
 THEN RAISE EXCEPTION 'Another actor lost routing'; END IF;
 PERFORM set_config('p6one.test_actor',v_actor::text,true);

 UPDATE public.platform_access_grants SET justification='Ordinary grant' WHERE id=v_grant;
 IF p6one_finance_period.demo_recipe_grant_state(v_tenant) IS DISTINCT FROM 'inconsistent'
 THEN RAISE EXCEPTION 'Changed registered marker bypassed the guard'; END IF;
 UPDATE public.platform_access_grants SET status='suspended' WHERE id=v_grant;
 IF p6one_finance_period.demo_recipe_grant_state(v_tenant) IS DISTINCT FROM 'inconsistent'
 THEN RAISE EXCEPTION 'Missing live platform grant bypassed an active batch'; END IF;
 UPDATE p6one_demo_finance_recipe.grant_batches SET revoked_at=v_now WHERE id=v_batch;
 IF (public.p6_finance_period_command(v_tenant,v_project,'create',current_date,'{}')->>'id') IS DISTINCT FROM v_project::text
 THEN RAISE EXCEPTION 'Revoked batch left a lasting extra restriction'; END IF;
 RAISE NOTICE 'PASS identified batch only, orphan fail-closed, ordinary dated scope, exact route, restrictive direct writes, read and revocation';
END
$test$;
ROLLBACK;

\ir demo-finance-period-recipe-isolation-rollback.sql
DO $rollback$
BEGIN
 IF NOT has_function_privilege('authenticated','public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)','EXECUTE')
    OR NOT has_function_privilege('authenticated','p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)','EXECUTE')
    OR has_function_privilege('authenticated','p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)','EXECUTE')
 THEN RAISE EXCEPTION 'Ordinary RPC ACL not restored after revocation'; END IF;
 IF p6one_finance_period.demo_recipe_period_table_guarded() IS TRUE
    OR NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='project_financial_periods'
      AND policyname='fixture_period_access' AND permissive='PERMISSIVE')
    OR EXISTS (SELECT FROM pg_policies WHERE schemaname='public' AND tablename='project_financial_periods'
      AND starts_with(policyname,'p6one_demo_recipe_period_'))
    OR EXISTS (SELECT FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) action(permission)
      WHERE NOT has_table_privilege('authenticated','public.project_financial_periods',action.permission))
 THEN RAISE EXCEPTION 'Original table policies or privileges changed after rollback'; END IF;
 RAISE NOTICE 'PASS reversible routing and original RPC and table ACL';
END
$rollback$;
