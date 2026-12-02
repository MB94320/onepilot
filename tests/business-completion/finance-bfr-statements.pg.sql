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

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT '00000000-0000-0000-0000-000000000011'::uuid
$$;
CREATE FUNCTION p6one_session_read.require_active(p_aal2 boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_aal2 AND current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN
   RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501';
 END IF;
END $$;
CREATE FUNCTION public.is_organization_member(p_tenant uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_tenant='00000000-0000-0000-0000-000000000001'::uuid
$$;
CREATE FUNCTION public.current_organization_role(p_tenant uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce(current_setting('fixture.role',true),'tenant_owner')
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_module='finance'
    AND (p_permission='READ' OR p_permission='WRITE' AND current_setting('fixture.readonly',true) IS DISTINCT FROM 'yes')
$$;
CREATE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_scope='finance.cash'
   AND p_action IN ('view','create','edit') AND current_setting('fixture.scope',true) IS DISTINCT FROM 'denied'
$$;
CREATE FUNCTION public.p6_money_reporting_context(p_tenant uuid,p_module text,p_scope text,p_scope_id uuid,p_date date)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('reporting_currency',nullif(current_setting('fixture.report_currency',true),''))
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
 "turnover":{"amountMinor":12000,"from":"2026-01-01","to":"2026-03-31","sourceLine":"account 7"}}';
 v_modified jsonb := jsonb_set(v_snapshot,'{balances,0,amountMinor}','900');
 v_state jsonb;
BEGIN
 PERFORM set_config('fixture.role','tenant_owner',true);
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
 PERFORM set_config('fixture.role','platform_founder',true);
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get');
  RAISE EXCEPTION 'BFR_FOUNDER_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.role','tenant_owner',true);
 PERFORM set_config('fixture.scope','denied',true);
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get');
  RAISE EXCEPTION 'BFR_TREASURY_DENIAL_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.scope','allowed',true);
 v_state := public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','get');
 IF v_state->>'canWrite' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'BFR_UNCONFIGURED_CURRENCY_WRITABLE'; END IF;
 PERFORM set_config('fixture.report_currency','USD',true);
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',0,v_snapshot);
  RAISE EXCEPTION 'BFR_OTHER_CURRENCY_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.report_currency','EUR',true);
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
    OR v_state->>'canWrite' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'BFR_PRIOR_REVISION_NOT_PRESERVED'; END IF;
 BEGIN
  PERFORM public.p6one_finance_bfr_statement(v_tenant,v_date,'EUR','save',2,v_snapshot);
  RAISE EXCEPTION 'BFR_READONLY_WRITE_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS BFR AAL2, tenant, Founder refusal, Treasury scope, reporting currency, payload, idempotence, conflict, older revision';
END
$fixture$;
COMMIT;

\ir ../../docs/p6one-v18/candidates/finance-bfr-statements-rollback.sql

DO $rollback$
BEGIN
 IF (SELECT count(*) FROM p6one_finance_bfr.revisions)<>2
  OR has_function_privilege('authenticated','public.p6one_finance_bfr_statement(uuid,date,text,text,integer,jsonb)','EXECUTE')
  OR has_schema_privilege('authenticated','p6one_finance_bfr','USAGE') THEN
  RAISE EXCEPTION 'BFR_ROLLBACK_INCOMPLETE';
 END IF;
 RAISE NOTICE 'PASS rollback preserves both BFR revisions and disables RPC';
END
$rollback$;
