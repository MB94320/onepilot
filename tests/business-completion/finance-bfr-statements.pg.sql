\set ON_ERROR_STOP on
-- Run only against an empty disposable PostgreSQL database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_finance_period;
CREATE TABLE public.organizations (id uuid PRIMARY KEY);
INSERT INTO public.organizations VALUES ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002');
CREATE TABLE public.organization_members (organization_id uuid,user_id uuid,status text,
 suspended_at timestamptz,revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz);
INSERT INTO public.organization_members VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','active',NULL,NULL,clock_timestamp()-interval '30 days',NULL),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012','active',NULL,NULL,clock_timestamp()-interval '30 days',NULL);
CREATE TABLE public.platform_subscriptions (organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements (plan_version_id uuid,entitlement_key text,enabled boolean);
INSERT INTO public.platform_subscriptions VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000021',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES ('00000000-0000-0000-0000-000000000021','module.finance',true);
CREATE TABLE public.platform_access_grants (
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,submodule_keys text[],action_keys text[],
 access_level text,permission_matrix jsonb,effect text,status text,suspended_at timestamptz,archived_at timestamptz,
 starts_at timestamptz,ends_at timestamptz
);
CREATE TABLE public.canonical_audit_events (
 actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb
);
INSERT INTO public.platform_access_grants VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',NULL,
  'finance',ARRAY['finance.billing'],ARRAY['view','create','edit'],'edit',NULL,'allow','active',NULL,NULL,clock_timestamp()-interval '30 days',NULL),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',NULL,
  'finance',ARRAY[]::text[],ARRAY[]::text[],'edit',NULL,'allow','active',NULL,NULL,clock_timestamp()-interval '30 days',NULL),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',NULL,
  'finance',ARRAY['finance.cash'],ARRAY['view','create','edit'],'edit',NULL,'allow','active',NULL,NULL,clock_timestamp()-interval '30 days',clock_timestamp()-interval '1 day');

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.actor',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',nullif(current_setting('fixture.aal',true),''))
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT ON public.organization_members TO authenticated;
CREATE FUNCTION p6one_session_read.require_active(p_aal2 boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF (p_aal2 AND current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2')
  OR current_setting('fixture.session_revoked',true)='yes' THEN
   RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
END $$;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid() AND m.status='active')
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT coalesce(current_setting('fixture.founder',true),'')='yes'
$$;
CREATE FUNCTION public.current_hr_employee_id(p_tenant uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT '00000000-0000-0000-0000-000000000031'::uuid
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='finance'
    AND (NOT public.is_platform_superadmin() OR current_setting('fixture.founder_scope',true)='approved')
    AND (p_permission IN ('READ','APPROVE') OR p_permission='WRITE' AND current_setting('fixture.readonly',true) IS DISTINCT FROM 'yes')
$$;
CREATE FUNCTION public.p6one_authorization_decision(p_tenant uuid,p_module text,p_permission text,p_scope text,p_id uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('source',CASE
  WHEN public.p6one_authorize(p_tenant,p_module,p_permission,p_scope,p_id) IS NOT TRUE THEN 'tenant_boundary'
  WHEN public.is_platform_superadmin() THEN 'founder_demo_tenant' ELSE 'role' END)
$$;

\ir ../../docs/p6one-v18/candidates/finance-bfr-statements.sql

DO $security$
BEGIN
 IF has_table_privilege('authenticated','p6one_finance_bfr.revisions','SELECT,INSERT,UPDATE,DELETE')
  OR has_function_privilege('anon','public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb)','EXECUTE')
  OR has_function_privilege('service_role','public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb)','EXECUTE') THEN
   RAISE EXCEPTION 'BFR_ACL_TOO_BROAD';
 END IF;
END
$security$;

-- The current DEMO lacks the governed reporting RPC. Access to Cash history
-- still works after a narrow grant, but there is no persistence without it.
SET fixture.actor='00000000-0000-0000-0000-000000000011';
SET fixture.aal='aal2';
SET ROLE authenticated;
DO $security$
BEGIN
 BEGIN
  PERFORM public.p6one_finance_bfr_statement('00000000-0000-0000-0000-000000000001','2026-03-31','EUR','get');
  RAISE EXCEPTION 'Billing-only, expired or module-only grant opened Cash';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$security$;
RESET ROLE;

INSERT INTO public.platform_access_grants VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',NULL,
  'finance',ARRAY['finance.cash'],ARRAY['view','create','edit'],'view','{"finance.cash":{"level":"edit"}}','allow','active',NULL,NULL,clock_timestamp()-interval '30 days',NULL);
SET ROLE authenticated;
DO $reporting_policy$
DECLARE state jsonb:=public.p6one_finance_bfr_statement('00000000-0000-0000-0000-000000000001','2026-03-31','EUR','get');
BEGIN
 IF state->>'canWrite' IS DISTINCT FROM 'false' OR state->>'reportingPolicy' IS DISTINCT FROM 'unavailable' THEN
  RAISE EXCEPTION 'Missing reporting RPC failed closed incorrectly';
 END IF;
END
$reporting_policy$;
RESET ROLE;

-- Compose the actual governed policy migration, with its explicit local target.
ALTER ROLE service_role BYPASSRLS;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
-- Render finance-money-configuration-bundle.ps1 -Database postgres and pass
-- its absolute path through psql -v money_bundle_path=...
\i :money_bundle_path
DO $money_acl$
BEGIN
 IF has_function_privilege('anon','public.p6_money_reporting_context(uuid,text,text,uuid,date)','EXECUTE')
  OR has_function_privilege('service_role','public.p6_money_reporting_context(uuid,text,text,uuid,date)','EXECUTE')
  OR has_function_privilege('service_role','public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text)','EXECUTE')
  OR has_table_privilege('service_role','public.p6_money_configuration_versions','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  OR has_table_privilege('authenticated','public.p6_money_configuration_versions','INSERT,UPDATE,DELETE,TRUNCATE')
  OR NOT has_table_privilege('authenticated','public.p6_money_configuration_versions','SELECT')
  OR NOT has_function_privilege('authenticated','public.p6_money_reporting_context(uuid,text,text,uuid,date)','EXECUTE')
  OR has_function_privilege('anon','p6one_session_read.money_configuration_aal2()','EXECUTE')
  OR has_function_privilege('service_role','p6one_session_read.money_configuration_aal2()','EXECUTE')
  OR (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='public.p6_money_configuration_versions'::regclass) IS NOT TRUE
 THEN RAISE EXCEPTION 'BFR_MONEY_CONFIGURATION_ACL_DRIFT'; END IF;
END
$money_acl$;
SET ROLE authenticated;
DO $reporting_policy$
DECLARE state jsonb:=public.p6one_finance_bfr_statement('00000000-0000-0000-0000-000000000001','2026-03-31','EUR','get');
BEGIN
 IF state->>'canWrite' IS DISTINCT FROM 'false' OR state->>'reportingPolicy' IS DISTINCT FROM 'not_configured' THEN
  RAISE EXCEPTION 'Unconfigured reporting policy failed closed incorrectly';
 END IF;
END
$reporting_policy$;
SELECT public.p6_money_configuration_command(
 '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000041','POLICY','DRAFT',0,
 '{"reporting_currency":"EUR","effective_from":"2026-03-01","effective_to":"2026-03-31","decimal_places":2,"rounding":"HALF_UP","allow_negative":false,"rate_type_by_nature":{}}',
 '00000000-0000-0000-0000-000000000042','Propose dated test currency');
DO $money_boundary$
DECLARE tenant uuid := '00000000-0000-0000-0000-000000000001';
 foreign_tenant uuid := '00000000-0000-0000-0000-000000000002';
 record uuid := '00000000-0000-0000-0000-000000000041';
 request uuid := '00000000-0000-0000-0000-000000000044';
 mode text;
BEGIN
 IF (SELECT count(*) FROM public.p6_money_configuration_versions WHERE organization_id=tenant)<>1 THEN
  RAISE EXCEPTION 'AAL2 currency history unavailable';
 END IF;
 BEGIN
  PERFORM public.p6_money_configuration_command(tenant,record,'POLICY','APPROVE',1,'{}',request,'Self approval');
  RAISE EXCEPTION 'Self approval accepted';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM <> 'MONEY_INDEPENDENT_DECISION_REQUIRED' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_money_configuration_command(foreign_tenant,record,'POLICY','APPROVE',1,'{}',request,'Cross-tenant approval');
  RAISE EXCEPTION 'Cross-tenant approval accepted';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM <> 'MONEY_CONFIGURATION_DENIED' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_money_reporting_context(foreign_tenant,'finance','tenant',null,'2026-03-31');
  RAISE EXCEPTION 'Cross-tenant currency read accepted';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM <> 'MONEY_CONTEXT_DENIED' THEN RAISE; END IF;
 END;
 FOREACH mode IN ARRAY ARRAY['aal1','revoked'] LOOP
  PERFORM set_config('fixture.aal',CASE WHEN mode='aal1' THEN 'aal1' ELSE 'aal2' END,true);
  PERFORM set_config('fixture.session_revoked',CASE WHEN mode='revoked' THEN 'yes' ELSE 'no' END,true);
  IF EXISTS(SELECT 1 FROM public.p6_money_configuration_versions WHERE organization_id=tenant) THEN
   RAISE EXCEPTION 'Session % read currency history',mode;
  END IF;
  BEGIN
   PERFORM public.p6_money_configuration_command(tenant,record,'POLICY','APPROVE',1,'{}',request,'Unavailable session');
   RAISE EXCEPTION 'Session % reached currency command',mode;
  EXCEPTION WHEN insufficient_privilege THEN
   IF SQLERRM <> 'MONEY_CONFIGURATION_DENIED' THEN RAISE; END IF;
  END;
  BEGIN
   PERFORM public.p6_money_reporting_context(tenant,'finance','tenant',null,'2026-03-31');
   RAISE EXCEPTION 'Session % reached currency context',mode;
  EXCEPTION WHEN insufficient_privilege THEN
   IF SQLERRM <> 'MONEY_CONTEXT_DENIED' THEN RAISE; END IF;
  END;
 END LOOP;
 RAISE NOTICE 'PASS currency history, independent approval, cross-tenant refusal, and AAL1/revoked-session refusal';
END
$money_boundary$;
SET fixture.actor='00000000-0000-0000-0000-000000000012';
SELECT public.p6_money_configuration_command(
 '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000041','POLICY','APPROVE',1,
 '{}','00000000-0000-0000-0000-000000000043','Appoint dated test currency');
SET fixture.actor='00000000-0000-0000-0000-000000000011';
RESET ROLE;

-- An exact-deny creates no capability even for a principal with a Cash allow.
INSERT INTO public.platform_access_grants VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011',NULL,
  'finance',ARRAY['finance.cash'],ARRAY['view'],'view',NULL,'deny','active',NULL,NULL,clock_timestamp()-interval '30 days',NULL);
SET ROLE authenticated;
DO $security$
BEGIN
 BEGIN
  PERFORM public.p6one_finance_bfr_statement('00000000-0000-0000-0000-000000000001','2026-03-31','EUR','get');
  RAISE EXCEPTION 'Treasury denial ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$security$;
RESET ROLE;
UPDATE public.platform_access_grants SET suspended_at=clock_timestamp() WHERE effect='deny';

BEGIN;
SET LOCAL ROLE authenticated;
DO $fixture$
DECLARE
 v_tenant uuid := '00000000-0000-0000-0000-000000000001';
 v_other uuid := '00000000-0000-0000-0000-000000000002';
 v_date date := DATE '2026-03-31';
 v_snapshot jsonb := '{
 "version":1,"scope":{"organizationId":"00000000-0000-0000-0000-000000000001","legalEntityId":null,"asOf":"2026-03-31","currency":"EUR"},"sourceDocument":"DEMO balance",
 "balances":[{"category":"tradeReceivables","sourceLine":"account 411","amountMinor":800,"treatment":"reconciled"},
 {"category":"inventoryAndWorkInProgress","sourceLine":"account 33","amountMinor":0,"treatment":"not_applicable","explanation":"No inventory"}],
 "turnover":{"amountMinor":12000,"from":"2026-01-01","to":"2026-03-31","sourceLine":"account 7"},
 "cashConversion":{"from":"2026-01-01","to":"2026-03-31",
 "averageInventory":{"amountMinor":0,"sourceLine":"average inventory"},"averageTradeReceivables":{"amountMinor":500,"sourceLine":"average receivables"},
 "averageTradePayables":{"amountMinor":300,"sourceLine":"average payables"},"costOfSales":{"amountMinor":3000,"sourceLine":"cost of sales"},
 "creditSales":{"amountMinor":2250,"sourceLine":"credit sales"},"creditPurchases":{"amountMinor":2700,"sourceLine":"credit purchases"}}}';
 v_modified jsonb := jsonb_set(v_snapshot,'{balances,0,amountMinor}','900');
 v_state jsonb;
BEGIN
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get');
  RAISE EXCEPTION 'BFR_AAL1_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal','aal2',true);
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_other,v_date,'EUR','get');
  RAISE EXCEPTION 'BFR_OTHER_TENANT_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.founder','yes',true);
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get');
  RAISE EXCEPTION 'BFR_FOUNDER_OUTSIDE_SCOPE_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.founder_scope','approved',true);
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000012',true);
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get');
 IF v_state->>'canWrite' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'BFR_CANONICAL_FOUNDER_AUTHORITY_NOT_USED'; END IF;
 PERFORM set_config('fixture.actor','00000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('fixture.founder','no',true);
 v_state := public.p6one_finance_bfr_statement(v_tenant,DATE '2026-04-30','EUR','get');
 IF v_state->>'canWrite' IS DISTINCT FROM 'false' OR v_state->>'reportingPolicy' IS DISTINCT FROM 'not_configured' THEN
   RAISE EXCEPTION 'Non-effective currency permitted writes';
 END IF;
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'USD','get');
 IF v_state->>'reportingPolicy' IS DISTINCT FROM 'mismatch' THEN RAISE EXCEPTION 'Currency mismatch hidden'; END IF;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'USD','save',0,v_snapshot);
  RAISE EXCEPTION 'BFR_OTHER_CURRENCY_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,
    jsonb_set(v_snapshot,'{scope,organizationId}',to_jsonb(v_other)));
  RAISE EXCEPTION 'BFR_FORGED_SCOPE_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,
    jsonb_set(v_snapshot,'{balances,0,amountMinor}','3.2'));
  RAISE EXCEPTION 'BFR_FRACTIONAL_MINOR_UNIT_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,
    jsonb_set(v_snapshot,'{balances,1,sourceLine}','"ACCOUNT 411"'));
  RAISE EXCEPTION 'BFR_DOUBLE_COUNT_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,
    jsonb_set(v_snapshot,'{cashConversion,creditSales,sourceLine}','"ACCOUNT 7"'));
  RAISE EXCEPTION 'BFR_CASH_CONVERSION_DOUBLE_COUNT_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,
    jsonb_set(v_snapshot,'{cashConversion,to}','"2026-03-30"'));
  RAISE EXCEPTION 'BFR_CASH_CONVERSION_PAST_CUTOFF_ACCEPTED';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,v_snapshot);
 IF v_state->>'selectedRevision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'BFR_WRITE_UNCONFIRMED'; END IF;
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,v_snapshot);
 IF v_state->>'selectedRevision' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'BFR_RETRY_DUPLICATE'; END IF;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,v_modified);
  RAISE EXCEPTION 'BFR_STALE_REVISION_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',1,v_modified);
 IF v_state->>'selectedRevision' IS DISTINCT FROM '2' OR jsonb_array_length(v_state->'history')<>2 THEN
  RAISE EXCEPTION 'BFR_REVISION_MISSING'; END IF;
 PERFORM set_config('fixture.readonly','yes',true);
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get',1);
 IF v_state->>'selectedRevision' IS DISTINCT FROM '1' OR v_state->>'currentRevision' IS DISTINCT FROM '2'
    OR v_state#>>'{snapshot,balances,1,amountMinor}' IS DISTINCT FROM '800'
    OR v_state#>'{snapshot,cashConversion}' IS DISTINCT FROM v_snapshot->'cashConversion'
    OR v_state->>'canWrite' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'BFR_PRIOR_REVISION_NOT_PRESERVED'; END IF;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',2,v_snapshot);
  RAISE EXCEPTION 'BFR_READONLY_WRITE_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS BFR AAL2, tenant and Founder scope, Treasury, dated currency, cash conversion, idempotence and older revision';
END
$fixture$;
COMMIT;

BEGIN;
INSERT INTO public.platform_access_grants VALUES
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012',NULL,
  'finance',ARRAY['finance.cash'],ARRAY['view'],'view',NULL,'deny','active',NULL,NULL,clock_timestamp()-interval '1 minute',NULL);
SET LOCAL ROLE authenticated;
SET LOCAL fixture.actor='00000000-0000-0000-0000-000000000012';
SET LOCAL fixture.founder='yes';
SET LOCAL fixture.founder_scope='approved';
SET LOCAL fixture.aal='aal2';
DO $founder_deny$
BEGIN
 BEGIN
  PERFORM public.p6one_finance_bfr_statement('00000000-0000-0000-0000-000000000001','2026-03-31','EUR','get');
  RAISE EXCEPTION 'BFR_FOUNDER_CASH_DENY_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$founder_deny$;
ROLLBACK;

\ir ../../docs/p6one-v18/candidates/finance-bfr-statements-rollback.sql

DO $rollback$
BEGIN
 IF (SELECT count(*) FROM p6one_finance_bfr.revisions)<>2
  OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='finance.bfr_statement.save')<>2
  OR EXISTS(SELECT FROM public.canonical_audit_events WHERE metadata?'snapshot' OR metadata?'amountMinor')
  OR has_function_privilege('authenticated','public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb)','EXECUTE')
  OR has_schema_privilege('authenticated','p6one_finance_bfr','USAGE') THEN
  RAISE EXCEPTION 'BFR_ROLLBACK_INCOMPLETE';
 END IF;
 RAISE NOTICE 'PASS rollback preserves both BFR revisions and disables RPC';
END
$rollback$;

\ir ../../docs/p6one-v18/candidates/finance-money-configuration-rollback.sql
DO $money_rollback$
BEGIN
 IF (SELECT count(*) FROM public.p6_money_configuration_versions)<>2
  OR (SELECT count(*) FROM public.p6_money_configuration_versions WHERE state='APPROVED' AND document->>'reporting_currency'='EUR')<>1
  OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.p6_money_configuration_versions'::regclass
    AND tgname='p6_money_configuration_immutable' AND tgenabled='O')
  OR has_table_privilege('authenticated','public.p6_money_configuration_versions','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
  OR has_function_privilege('authenticated','public.p6_money_configuration_command(uuid,uuid,text,text,integer,jsonb,uuid,text)','EXECUTE')
  OR has_function_privilege('authenticated','public.p6_money_reporting_context(uuid,text,text,uuid,date)','EXECUTE')
 THEN RAISE EXCEPTION 'BFR_MONEY_CONFIGURATION_ROLLBACK_INCOMPLETE'; END IF;
 RAISE NOTICE 'PASS dated currency retains both governed revisions and disables history and RPCs on rollback';
END
$money_rollback$;
