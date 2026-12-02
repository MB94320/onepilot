-- Local candidate. Installs the guard before any recipe batch is enabled.
-- The canonical period command is retained unchanged for ordinary actors.
BEGIN;

CREATE FUNCTION p6one_finance_period.demo_recipe_grant_state(p_tenant uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=statement_timestamp();
 v_state text;
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL THEN RETURN 'none'; END IF;
 IF to_regclass('p6one_demo_finance_recipe.grant_batches') IS NULL THEN
   IF EXISTS (
     SELECT FROM public.platform_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
       AND g.effect='allow' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
       AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
       AND starts_with(g.justification,'Temporary DEMO Finance recipe ')
   ) THEN RETURN 'inconsistent'; END IF;
   RETURN 'none';
 END IF;

 WITH candidates AS (
   SELECT g.justification,b.id AS batch_id,
     b.id IS NOT NULL AND b.case_key IN ('orion-owner','nexa-approver','asteria-approver','asteria-writer')
       AND b.revoked_at IS NULL AND b.starts_at<=v_now AND b.ends_at>v_now
       AND g.starts_at=b.starts_at AND g.ends_at=b.ends_at
       AND g.justification='Temporary DEMO Finance recipe '||b.id::text
       AND 'finance.billing'=ANY(g.submodule_keys) AS valid
   FROM public.platform_access_grants g
   LEFT JOIN p6one_demo_finance_recipe.grant_batches b
     ON b.organization_id=g.organization_id AND b.user_id=g.user_id AND g.id=ANY(b.platform_ids)
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
     AND g.effect='allow' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
 )
 SELECT CASE
   WHEN bool_or((batch_id IS NOT NULL OR starts_with(justification,'Temporary DEMO Finance recipe ')) AND valid IS NOT TRUE)
   THEN 'inconsistent'
   WHEN bool_or(valid) THEN 'active'
   ELSE 'none' END
 INTO v_state FROM candidates;
 IF v_state='none' AND EXISTS (
   SELECT FROM p6one_demo_finance_recipe.grant_batches batch
   WHERE batch.organization_id=p_tenant AND batch.user_id=v_actor
     AND batch.revoked_at IS NULL AND batch.starts_at<=v_now AND batch.ends_at>v_now
 ) THEN RETURN 'inconsistent'; END IF;
 RETURN v_state;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_recipe_grant_state(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_period.demo_recipe_period_command(
 p_organization_id uuid,p_project_id uuid,p_operation text,p_period_start date,p_values jsonb,
 p_record_id uuid,p_expected_updated_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
BEGIN
 IF p6one_finance_period.demo_recipe_grant_state(p_organization_id) IS DISTINCT FROM 'none' THEN
   RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_DENIED' USING ERRCODE='42501';
 END IF;
 RETURN p6one_finance_period.command(p_organization_id,p_project_id,p_operation,p_period_start,p_values,
   p_record_id,p_expected_updated_at);
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)
 TO authenticated;

-- Retarget only the established public forwarding wrapper, preserving its
-- argument names, defaults, ACL, security mode and return shape.
DO $preflight$
DECLARE
 v_public regprocedure:=to_regprocedure('public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)');
 v_core regprocedure:=to_regprocedure('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)');
 v_def text;
 v_previous constant text:='p6one_finance_period.command(';
BEGIN
 IF v_public IS NULL OR v_core IS NULL
   OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_public AND NOT prosecdef AND prorettype='jsonb'::regtype)
   OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=v_core AND prosecdef AND prorettype='jsonb'::regtype)
   OR has_function_privilege('authenticated',v_public,'EXECUTE') IS NOT TRUE
   OR has_function_privilege('authenticated',v_core,'EXECUTE') IS NOT TRUE
   OR has_function_privilege('anon',v_public,'EXECUTE') IS NOT FALSE
   OR has_function_privilege('anon',v_core,'EXECUTE') IS NOT FALSE
 THEN RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_CONTRACT_CHANGED'; END IF;
 v_def:=pg_get_functiondef(v_public);
 IF (length(v_def)-length(replace(v_def,v_previous,'')))<>length(v_previous)
 THEN RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_FORWARDER_CHANGED'; END IF;
 IF has_function_privilege('service_role',v_public,'EXECUTE')
    AND has_function_privilege('service_role',v_core,'EXECUTE') THEN
   GRANT EXECUTE ON FUNCTION p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)
    TO service_role;
 END IF;
 EXECUTE replace(v_def,v_previous,'p6one_finance_period.demo_recipe_period_command(');
END
$preflight$;
REVOKE EXECUTE ON FUNCTION p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)
 FROM authenticated;

CREATE FUNCTION p6one_finance_period.demo_recipe_period_route_guarded()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT EXISTS (
   SELECT FROM pg_proc forwarder
   WHERE forwarder.oid=to_regprocedure('public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)')
     AND NOT forwarder.prosecdef AND strpos(forwarder.prosrc,'p6one_finance_period.demo_recipe_period_command(')>0
 ) AND EXISTS (
   SELECT FROM pg_proc guard
   WHERE guard.oid=to_regprocedure('p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)')
     AND guard.prosecdef AND strpos(guard.prosrc,'p6one_finance_period.demo_recipe_grant_state(')>0
     AND strpos(guard.prosrc,'FINANCE_PERIOD_DEMO_RECIPE_DENIED')>0
 ) AND has_function_privilege('authenticated',
   to_regprocedure('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)'),'EXECUTE') IS FALSE
 AND has_function_privilege('anon',
   to_regprocedure('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)'),'EXECUTE') IS FALSE
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_recipe_period_route_guarded() FROM PUBLIC, anon, authenticated, service_role;

-- Keep existing ACLs and permissive policies. Only a scoped recipe actor (or
-- an inconsistent recipe marker) loses direct writes in the affected tenant.
DO $preflight$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_class WHERE oid=to_regclass('public.project_financial_periods') AND relrowsecurity
 ) THEN RAISE EXCEPTION 'FINANCE_PERIOD_DEMO_RECIPE_RLS_REQUIRED'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_finance_period.demo_recipe_period_table_write_allowed(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
 SELECT p6one_finance_period.demo_recipe_grant_state(p_tenant)='none'
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_recipe_period_table_write_allowed(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.demo_recipe_period_table_write_allowed(uuid) TO authenticated;

CREATE POLICY p6one_demo_recipe_period_insert_guard ON public.project_financial_periods
 AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id));
CREATE POLICY p6one_demo_recipe_period_update_guard ON public.project_financial_periods
 AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id))
 WITH CHECK (p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id));
CREATE POLICY p6one_demo_recipe_period_delete_guard ON public.project_financial_periods
 AS RESTRICTIVE FOR DELETE TO authenticated
 USING (p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id));

CREATE FUNCTION p6one_finance_period.demo_recipe_period_table_guarded()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 WITH relation AS (
   SELECT relation.oid FROM pg_class relation
   JOIN pg_roles actor ON actor.rolname='authenticated'
   WHERE relation.oid=to_regclass('public.project_financial_periods')
     AND relation.relkind='r' AND relation.relrowsecurity
     AND NOT actor.rolsuper AND NOT actor.rolbypassrls
     AND (relation.relforcerowsecurity OR NOT pg_has_role(actor.oid,relation.relowner,'USAGE'))
 ), expected(policy_name,command,using_guard,check_guard) AS (
   VALUES ('p6one_demo_recipe_period_insert_guard','a',false,true),
      ('p6one_demo_recipe_period_update_guard','w',true,true),
      ('p6one_demo_recipe_period_delete_guard','d',true,false)
 ), guard(expression) AS (
   VALUES ('p6one_finance_period.demo_recipe_period_table_write_allowed(organization_id)')
 )
 SELECT EXISTS (SELECT FROM relation)
 AND NOT EXISTS (
   SELECT FROM expected CROSS JOIN relation CROSS JOIN guard
   LEFT JOIN pg_policy policy ON policy.polrelid=relation.oid AND policy.polname=expected.policy_name
   WHERE policy.oid IS NULL OR policy.polpermissive
     OR policy.polcmd::text IS DISTINCT FROM expected.command
     OR policy.polroles IS DISTINCT FROM ARRAY[to_regrole('authenticated')::oid]
     OR pg_get_expr(policy.polqual,policy.polrelid) IS DISTINCT FROM
         CASE WHEN expected.using_guard THEN guard.expression END
     OR pg_get_expr(policy.polwithcheck,policy.polrelid) IS DISTINCT FROM
         CASE WHEN expected.check_guard THEN guard.expression END
 ) AND EXISTS (
   SELECT FROM pg_proc checker
   WHERE checker.oid=to_regprocedure('p6one_finance_period.demo_recipe_period_table_write_allowed(uuid)')
     AND checker.prosecdef AND strpos(checker.prosrc,'p6one_finance_period.demo_recipe_grant_state(p_tenant)=''none''')>0
     AND has_function_privilege('authenticated',checker.oid,'EXECUTE')
     AND NOT has_function_privilege('anon',checker.oid,'EXECUTE')
 )
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_recipe_period_table_guarded() FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
