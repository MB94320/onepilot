\set ON_ERROR_STOP on
-- PostgreSQL disposable database only. The canonical period body is supplied by
-- the fixture runner and kept separate from the durable binding patch.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_finance_period;
CREATE SCHEMA p6one_session_read;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL);
CREATE TABLE public.organizations(id uuid PRIMARY KEY,slug text);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text,
 starts_at timestamptz,ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid,code text,archived_at timestamptz);
CREATE TABLE public.platform_access_grants(id uuid PRIMARY KEY,organization_id uuid,user_id uuid,module_key text,
 effect text,status text,starts_at timestamptz,ends_at timestamptz,suspended_at timestamptz,archived_at timestamptz,
 submodule_keys text[],action_keys text[],justification text);
CREATE TABLE public.canonical_access_grants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,user_id uuid,module_key text,
 permission_key text,scope_key text,scope_id uuid,effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.project_financial_periods(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,project_id uuid NOT NULL,
 period_start date NOT NULL,period_end date NOT NULL, updated_at timestamptz DEFAULT clock_timestamp(), archived_at timestamptz,
 baseline_budget numeric,production_amount numeric,earned_value numeric,actual_cost numeric,purchase_amount numeric,
 expense_amount numeric,forecast_production_amount numeric,forecast_cost_amount numeric,forecast_to_complete numeric,
 invoiced_amount numeric,forecast_invoice_amount numeric,payment_terms_days int,invoice_reference text,
 invoice_date date,invoice_due_date date,collected_amount numeric,collection_status text,next_reminder_date date,
 forecast_collection_date date,collection_owner_name text,dispute_reason text,comment text,
 UNIQUE(organization_id,project_id,period_start));
ALTER TABLE public.project_financial_periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_period_access ON public.project_financial_periods
 FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_financial_periods TO authenticated;
GRANT USAGE ON SCHEMA p6one_finance_period TO authenticated;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
RETURN nullif(current_setting('fixture.uid',true),'')::uuid;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
RETURN jsonb_build_object('aal',nullif(current_setting('fixture.aal',true),''));
CREATE FUNCTION p6one_session_read.require_active(p_self boolean) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN
  RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END
$$;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE
RETURN EXISTS (SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid() AND m.status='active');
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
RETURN false;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_action text,
 p_scope text DEFAULT 'tenant',p_id uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE
RETURN public.is_organization_member(p_tenant) AND p_module IN ('projects','finance') AND p_action IN ('READ','WRITE')
 AND NOT EXISTS (SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
  AND g.module_key=p_module AND g.permission_key=p_action AND g.effect='deny' AND g.revoked_at IS NULL
  AND (g.scope_key='tenant' OR (g.scope_key=p_scope AND (g.scope_id IS NULL OR g.scope_id=p_id))));
CREATE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
 RETURNS boolean LANGUAGE sql STABLE
RETURN p_scope IN ('finance.billing','finance.margins') AND public.is_organization_member(p_tenant)
 AND p_action IN ('view','create','edit');

\ir :period_core_fixture
CREATE FUNCTION public.p6_finance_period_command(
 p_organization_id uuid,p_project_id uuid,p_operation text,p_period_start date,p_values jsonb,
 p_record_id uuid DEFAULT NULL,p_expected_updated_at timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_period.command(p_organization_id,p_project_id,p_operation,p_period_start,p_values,p_record_id,p_expected_updated_at)
$body$;
REVOKE ALL ON FUNCTION public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.p6_finance_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz) TO authenticated;
\ir demo-finance-period-recipe-isolation.sql
CREATE TEMP TABLE fixture_original_defs AS
SELECT p.oid AS target,pg_get_functiondef(p.oid) AS definition FROM pg_proc p
WHERE p.oid IN ('p6one_finance_period.demo_recipe_grant_state(uuid)'::regprocedure,
 'p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)'::regprocedure,
 'p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)'::regprocedure);
\ir demo-finance-durable-period-guard.sql

INSERT INTO public.organizations VALUES ('00000000-0000-4000-8000-000000000001','orion-freelance'),
 ('00000000-0000-4000-8000-000000000002','nexa-conseil');
INSERT INTO auth.users VALUES ('00000000-0000-4000-8000-000000000011','orion-freelance.owner@demo360.example.test'),
 ('00000000-0000-4000-8000-000000000012','ordinary@example.test');
INSERT INTO public.organization_members VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','owner','active',now(),NULL,NULL,NULL),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','manager','active',now(),NULL,NULL,NULL);
INSERT INTO public.project_projects VALUES
 ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000001','PRJ-2026-002',NULL),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000001','PRJ-2026-003',NULL),
 ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000002','PRJ-2026-002',NULL);
INSERT INTO public.project_financial_periods
 (id,organization_id,project_id,period_start,period_end,updated_at,production_amount,invoiced_amount,collected_amount,invoice_reference)
VALUES ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021',
  '2026-03-01','2026-03-31','2026-03-01 UTC',100,60,10,'FIXTURE-INV-01'),
 ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000022',
  '2026-03-01','2026-03-31','2026-03-01 UTC',90,50,5,'FIXTURE-INV-02'),
 ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021',
  '2026-04-01','2026-04-30','2026-03-01 UTC',90,50,5,'FIXTURE-INV-02');

-- Only bindings and grant rows below simulate a successfully reviewed bootstrap.
INSERT INTO public.platform_access_grants VALUES
 ('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',
  'finance','allow','active',now(),NULL,NULL,NULL,ARRAY['finance.billing'],ARRAY['view','create','edit'],'Durable DEMO Finance recipe orion-owner');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
SELECT p.organization_id,'00000000-0000-4000-8000-000000000011','finance',a.key,'project',p.id,'allow',now()
FROM public.project_projects p CROSS JOIN (VALUES('READ'),('WRITE')) a(key)
WHERE p.organization_id='00000000-0000-4000-8000-000000000001';
INSERT INTO p6one_finance_period.demo_durable_period_bindings(platform_grant_id,organization_id,user_id,project_id,period_start,case_key,submodule_key)
 VALUES('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',
 '00000000-0000-4000-8000-000000000021','2026-03-01','orion-owner','finance.billing');

SET ROLE authenticated;
SELECT set_config('fixture.uid','00000000-0000-4000-8000-000000000011',false),set_config('fixture.aal','aal2',false);
DO $proof$
DECLARE
 tenant uuid:='00000000-0000-4000-8000-000000000001';
 project uuid:='00000000-0000-4000-8000-000000000021';
 neighbor uuid:='00000000-0000-4000-8000-000000000022';
 foreign_project uuid:='00000000-0000-4000-8000-000000000023';
 period_id uuid:='00000000-0000-4000-8000-000000000031';
 updated timestamp with time zone:='2026-03-01 UTC';
 projection jsonb;
BEGIN
 IF EXISTS(SELECT FROM public.project_financial_periods) OR
    has_table_privilege('authenticated','p6one_finance_period.demo_durable_period_bindings','SELECT,INSERT,UPDATE,DELETE') OR
    has_function_privilege('authenticated','p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)','EXECUTE') THEN
   RAISE EXCEPTION 'Direct access is still unbounded';
 END IF;
 projection:=public.p6one_demo_durable_period(tenant,project,'2026-03-01','finance.billing');
 IF projection->>'id' IS DISTINCT FROM period_id::text OR (projection#>>'{values,invoiced_amount}')::numeric IS DISTINCT FROM 60
   OR (projection->'values') ?| ARRAY['production_amount','collected_amount','comment'] THEN
   RAISE EXCEPTION 'Projection leaked other Finance families';
 END IF;
 BEGIN
  PERFORM public.p6one_demo_durable_period(tenant,neighbor,'2026-03-01','finance.billing');
  RAISE EXCEPTION 'Neighbor became visible';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_demo_durable_period(tenant,foreign_project,'2026-03-01','finance.billing');
  RAISE EXCEPTION 'Foreign project became visible';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_finance_period_command(tenant,neighbor,'update','2026-03-01','{"invoiced_amount":55}',
    '00000000-0000-4000-8000-000000000032',updated);
  RAISE EXCEPTION 'Neighbor write accepted from unrelated canonical grant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_finance_period_command(tenant,project,'update','2026-04-01','{"invoiced_amount":55}',
    '00000000-0000-4000-8000-000000000033',updated);
  RAISE EXCEPTION 'Month outside binding writable';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_finance_period_command(tenant,project,'update','2026-03-01','{"invoiced_amount":62,"production_amount":101}',period_id,updated);
  RAISE EXCEPTION 'Mixed Billing/Margins write accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_finance_period_command(tenant,project,'update','2026-03-01','{"collected_amount":11}',period_id,updated);
  RAISE EXCEPTION 'Cash write accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.p6_finance_period_command(tenant,project,'update','2026-03-01','{"invoiced_amount":61}',period_id,updated);
 projection:=public.p6one_demo_durable_period(tenant,project,'2026-03-01','finance.billing');
 IF (projection#>>'{values,invoiced_amount}')::numeric IS DISTINCT FROM 61 THEN RAISE EXCEPTION 'Billing write not persisted, projection %',projection; END IF;
END
$proof$;
RESET ROLE;

-- An expired grant remains bounded and cannot fall back to ordinary authority.
UPDATE public.platform_access_grants SET ends_at=clock_timestamp()-interval '1 second' WHERE module_key='finance';
SET ROLE authenticated;
DO $proof$
BEGIN
 IF EXISTS(SELECT FROM public.project_financial_periods) THEN RAISE EXCEPTION 'Expired binding fell back to broad read'; END IF;
 BEGIN
  PERFORM public.p6one_demo_durable_period('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021',
    '2026-03-01','finance.billing');
  RAISE EXCEPTION 'Expired marker was accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$proof$;
SET fixture.uid='00000000-0000-4000-8000-000000000012';
DO $proof$
BEGIN
 IF (SELECT count(*) FROM public.project_financial_periods)<>3 THEN RAISE EXCEPTION 'Ordinary read changed'; END IF;
 PERFORM public.p6_finance_period_command('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000022',
   'update','2026-03-01','{"production_amount":99}','00000000-0000-4000-8000-000000000032','2026-03-01 UTC');
END
$proof$;
RESET ROLE;

UPDATE p6one_finance_period.demo_durable_period_bindings SET revoked_at=clock_timestamp();
\ir demo-finance-durable-period-rollback.sql
DO $proof$
BEGIN
 IF EXISTS(SELECT FROM fixture_original_defs WHERE pg_get_functiondef(target) IS DISTINCT FROM definition)
  OR (SELECT count(*) FROM p6one_finance_period.demo_durable_period_bindings WHERE revoked_at IS NOT NULL)<>1
  OR (SELECT count(*) FROM public.project_financial_periods)<>3
  OR has_function_privilege('authenticated','public.p6one_demo_durable_period(uuid,uuid,date,text)','EXECUTE') THEN
   RAISE EXCEPTION 'Rollback changed original authorization sources or records';
 END IF;
 RAISE NOTICE 'PASS durable exact project/month, field family projection and writes, direct read closed, expired grant refused, ordinary rights preserved, rollback';
END
$proof$;
