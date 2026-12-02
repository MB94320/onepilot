-- Local post-guard candidate, with an empty binding table and no grants issued.
-- Binding records restrict existing exact grants; they never confer a permission.
BEGIN;
SET LOCAL search_path=pg_catalog;

DO $contract$
BEGIN
 IF p6one_finance_period.demo_recipe_period_route_guarded() IS NOT TRUE
   OR p6one_finance_period.demo_recipe_period_table_guarded() IS NOT TRUE
   OR has_table_privilege('authenticated','public.project_financial_periods','TRUNCATE')
   OR has_table_privilege('anon','public.project_financial_periods','TRUNCATE') THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_PREREQUISITE_MISSING' USING ERRCODE='55000';
 END IF;
END
$contract$;

CREATE TABLE p6one_finance_period.demo_durable_period_bindings (
  platform_grant_id uuid NOT NULL,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  project_id uuid NOT NULL REFERENCES public.project_projects(id),
  period_start date NOT NULL CHECK (isfinite(period_start) AND extract(day FROM period_start)=1),
  case_key text NOT NULL CHECK (case_key IN ('orion-owner','nexa-approver','asteria-approver','asteria-writer')),
  submodule_key text NOT NULL CHECK (submodule_key IN ('finance.billing','finance.margins')),
  revoked_at timestamptz,
  PRIMARY KEY (platform_grant_id,project_id,period_start)
);
ALTER TABLE p6one_finance_period.demo_durable_period_bindings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_period.demo_durable_period_bindings FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX demo_durable_period_actor_idx ON p6one_finance_period.demo_durable_period_bindings(organization_id,user_id)
 WHERE revoked_at IS NULL;

CREATE FUNCTION p6one_finance_period.demo_durable_period_actor(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT EXISTS (
   SELECT FROM p6one_finance_period.demo_durable_period_bindings b
   WHERE b.organization_id=p_tenant AND b.user_id=auth.uid() AND b.revoked_at IS NULL
 ) OR EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=auth.uid() AND g.module_key='finance'
     AND g.effect='allow' AND g.status='active' AND g.suspended_at IS NULL AND g.archived_at IS NULL
     AND g.starts_at<=clock_timestamp() AND (g.ends_at IS NULL OR g.ends_at>clock_timestamp())
     AND starts_with(g.justification,'Durable DEMO Finance recipe ')
 );
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_durable_period_actor(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_finance_period.demo_durable_period_allowed(
 p_tenant uuid,p_project uuid,p_period date,p_scope text,p_action text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz:=clock_timestamp();
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR p_project IS NULL OR p_period IS NULL
   OR NOT isfinite(p_period) OR extract(day FROM p_period)<>1
   OR coalesce(p_action,'') NOT IN ('view','create','edit')
   OR (p_scope IS NOT NULL AND p_scope NOT IN ('finance.billing','finance.margins'))
   OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
   OR public.is_platform_superadmin() IS NOT FALSE
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ','project',p_project) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS NOT TRUE
   OR (p_action<>'view' AND (public.p6one_authorize(p_tenant,'finance','WRITE') IS NOT TRUE
     OR public.p6one_authorize(p_tenant,'finance','WRITE','project',p_project) IS NOT TRUE))
 THEN RETURN false; END IF;
 IF EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
     AND g.effect='allow' AND g.status='active' AND g.suspended_at IS NULL AND g.archived_at IS NULL
     AND g.starts_at<=v_now AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND starts_with(g.justification,'Temporary DEMO Finance recipe ')
 ) THEN RETURN false; END IF;
 IF to_regclass('p6one_demo_finance_recipe.grant_batches') IS NOT NULL THEN
   IF EXISTS (
     SELECT FROM p6one_demo_finance_recipe.grant_batches t
     WHERE t.organization_id=p_tenant AND t.user_id=v_actor AND t.revoked_at IS NULL AND t.ends_at>v_now
   ) THEN RETURN false; END IF;
 END IF;
 IF EXISTS (
   SELECT FROM (VALUES('READ'),('WRITE')) required(permission)
   WHERE (required.permission='READ' OR p_action<>'view') AND NOT EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key='finance'
       AND g.permission_key=required.permission AND g.scope_key='project' AND g.scope_id=p_project
       AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now
       AND (g.ends_at IS NULL OR g.ends_at>v_now)
   )
 ) THEN RETURN false; END IF;

 RETURN EXISTS (
   SELECT FROM p6one_finance_period.demo_durable_period_bindings b
   JOIN (VALUES
     ('orion-owner','orion-freelance','owner','owner',ARRAY['PRJ-2026-002','PRJ-2026-003'],true),
     ('nexa-approver','nexa-conseil','approver','manager',ARRAY['PRJ-2026-001','PRJ-2026-003'],true),
     ('asteria-approver','asteria-industries','approver','manager',ARRAY['PRJ-2026-001','PRJ-2026-004'],true),
     ('asteria-writer','asteria-industries','writer','member',ARRAY['PRJ-2026-001','PRJ-2026-004'],false)
   ) AS plan(case_key,slug,actor_alias,membership,project_codes,with_margins) ON plan.case_key=b.case_key
   JOIN public.organizations o ON o.id=b.organization_id AND o.slug=plan.slug
   JOIN auth.users u ON u.id=b.user_id AND u.email=plan.slug||'.'||plan.actor_alias||'@demo360.example.test'
   JOIN public.organization_members m ON m.organization_id=b.organization_id AND m.user_id=b.user_id
     AND m.role::text=plan.membership AND m.status::text='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND (m.starts_at IS NULL OR m.starts_at<=v_now) AND (m.ends_at IS NULL OR m.ends_at>v_now)
   JOIN public.project_projects p ON p.organization_id=b.organization_id AND p.id=b.project_id
     AND p.archived_at IS NULL AND p.code=ANY(plan.project_codes)
   JOIN public.platform_access_grants g ON g.id=b.platform_grant_id AND g.organization_id=b.organization_id
     AND g.user_id=b.user_id AND g.module_key='finance' AND g.submodule_keys=ARRAY[b.submodule_key]
     AND g.justification='Durable DEMO Finance recipe '||b.case_key
     AND p_action=ANY(g.action_keys) AND g.effect='allow' AND g.status='active'
     AND g.suspended_at IS NULL AND g.archived_at IS NULL AND g.starts_at<=v_now
     AND (g.ends_at IS NULL OR g.ends_at>v_now)
   WHERE b.organization_id=p_tenant AND b.user_id=v_actor AND b.project_id=p_project AND b.period_start=p_period
     AND b.revoked_at IS NULL AND (b.submodule_key='finance.billing' OR plan.with_margins)
     AND (p_scope IS NULL OR b.submodule_key=p_scope)
     AND p6one_finance_period.scope_allowed(p_tenant,b.submodule_key,p_action) IS TRUE
 );
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_durable_period_allowed(uuid,uuid,date,text,text) FROM PUBLIC, anon, authenticated, service_role;

-- Return only the selected Finance family's fields for an exact bound month.
CREATE FUNCTION p6one_finance_period.demo_durable_period_projection(p_tenant uuid,p_project uuid,p_period date,p_scope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_projection jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_scope IS NULL OR NOT p6one_finance_period.demo_durable_period_allowed(p_tenant,p_project,p_period,p_scope,'view') THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_build_object('id',r.id,'updatedAt',r.updated_at,'period',r.period_start,
   'values',CASE WHEN p_scope='finance.billing' THEN jsonb_build_object(
     'invoiced_amount',r.invoiced_amount,'forecast_invoice_amount',r.forecast_invoice_amount,
     'payment_terms_days',r.payment_terms_days,'invoice_reference',r.invoice_reference,
     'invoice_date',r.invoice_date,'invoice_due_date',r.invoice_due_date)
   ELSE jsonb_build_object('baseline_budget',r.baseline_budget,'production_amount',r.production_amount,
     'actual_cost',r.actual_cost,'purchase_amount',r.purchase_amount,'expense_amount',r.expense_amount,
     'forecast_production_amount',r.forecast_production_amount,'forecast_cost_amount',r.forecast_cost_amount,
     'forecast_to_complete',r.forecast_to_complete) END)
 INTO v_projection
 FROM public.project_financial_periods r
 WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.period_start=p_period AND r.archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_PERIOD_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN v_projection;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_durable_period_projection(uuid,uuid,date,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.demo_durable_period_projection(uuid,uuid,date,text) TO authenticated;

CREATE FUNCTION public.p6one_demo_durable_period(p_tenant uuid,p_project uuid,p_period date,p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_period.demo_durable_period_projection(p_tenant,p_project,p_period,p_scope)
$body$;
REVOKE ALL ON FUNCTION public.p6one_demo_durable_period(uuid,uuid,date,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_demo_durable_period(uuid,uuid,date,text) TO authenticated;

-- Raw period rows mix Billing, Margins and Cash columns. Only the narrow
-- projection above is available to durable actors.
CREATE FUNCTION p6one_finance_period.demo_durable_period_raw_read_allowed(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
 SELECT NOT p6one_finance_period.demo_durable_period_actor(p_tenant)
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.demo_durable_period_raw_read_allowed(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_finance_period.demo_durable_period_raw_read_allowed(uuid) TO authenticated;
CREATE POLICY p6one_durable_period_raw_read_guard ON public.project_financial_periods
 AS RESTRICTIVE FOR SELECT TO authenticated
 USING (p6one_finance_period.demo_durable_period_raw_read_allowed(organization_id));

DO $patch$
DECLARE item record; target regprocedure; original text;
BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('p6one_finance_period.demo_recipe_grant_state(uuid)',$before$ IF v_actor IS NULL OR p_tenant IS NULL THEN RETURN 'none'; END IF;$before$,$after$ IF v_actor IS NULL OR p_tenant IS NULL THEN RETURN 'none'; END IF;
 -- Older consumers cannot treat a durable bounded grant as an ordinary grant.
 IF p6one_finance_period.demo_durable_period_actor(p_tenant) THEN RETURN 'inconsistent'; END IF;$after$),
  ('p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)',$before$ IF p6one_finance_period.demo_recipe_grant_state(p_organization_id) IS DISTINCT FROM 'none' THEN$before$,$after$ IF p6one_finance_period.demo_durable_period_actor(p_organization_id) THEN
    PERFORM p6one_session_read.require_active(true);
    IF NOT p6one_finance_period.demo_durable_period_allowed(
       p_organization_id,p_project_id,p_period_start,NULL,
       CASE p_operation WHEN 'create' THEN 'create' WHEN 'update' THEN 'edit' END) THEN
       RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_SCOPE_DENIED' USING ERRCODE='42501';
    END IF;
 ELSIF p6one_finance_period.demo_recipe_grant_state(p_organization_id) IS DISTINCT FROM 'none' THEN$after$),
  ('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)',$before$ IF changed='{}' THEN RETURN jsonb_build_object('id',current_row.id,'updatedAt',current_row.updated_at); END IF;
 action_key := CASE p_operation WHEN 'create' THEN 'create' ELSE 'edit' END;$before$,$after$ action_key := CASE p_operation WHEN 'create' THEN 'create' ELSE 'edit' END;
 IF p6one_finance_period.demo_durable_period_actor(p_organization_id)
    AND NOT p6one_finance_period.demo_durable_period_allowed(
      p_organization_id,p_project_id,p_period_start,NULL,action_key) THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 IF changed='{}' THEN RETURN jsonb_build_object('id',current_row.id,'updatedAt',current_row.updated_at); END IF;$after$),
  ('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)',$before$  IF p6one_finance_period.scope_allowed(p_organization_id,required_scope,action_key) IS NOT TRUE THEN$before$,$after$  IF p6one_finance_period.scope_allowed(p_organization_id,required_scope,action_key) IS NOT TRUE
     OR (p6one_finance_period.demo_durable_period_actor(p_organization_id)
       AND NOT p6one_finance_period.demo_durable_period_allowed(
         p_organization_id,p_project_id,p_period_start,required_scope,action_key)) THEN$after$)
 ) AS patches(signature,anchor,replacement)
 LOOP
   target:=to_regprocedure(item.signature);
   IF target IS NULL THEN RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_CONTRACT_MISSING: %',item.signature; END IF;
   original:=pg_get_functiondef(target);
   IF (length(original)-length(replace(original,item.anchor,'')))<>length(item.anchor) THEN
     RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_CONTRACT_CHANGED: %',item.signature;
   END IF;
   EXECUTE replace(original,item.anchor,item.replacement);
 END LOOP;
END
$patch$;

DO $contract$
BEGIN
 IF p6one_finance_period.demo_recipe_period_route_guarded() IS NOT TRUE
   OR p6one_finance_period.demo_recipe_period_table_guarded() IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_GUARD_REGRESSION' USING ERRCODE='55000';
 END IF;
END
$contract$;
COMMIT;
