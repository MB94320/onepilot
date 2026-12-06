\set ON_ERROR_STOP on
\ir finance-source-evidence.test.pg.sql
-- The source evidence test already exercised the hosted-shaped dependencies and both product flows.
-- These extra fixture rows isolate the consumer's choice of authorization contract.
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,resource_bound boolean NOT NULL);
CREATE TABLE public.platform_access_grants (
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,archived_at timestamptz,
 suspended_at timestamptz,starts_at timestamptz,ends_at timestamptz,submodule_keys text[],action_keys text[]
);
CREATE TABLE public.fixture_exact_finance_authorities(organization_id uuid,user_id uuid,permission_key text,scope_key text,scope_id uuid,effect text);
REVOKE ALL ON public.fixture_exact_finance_authorities FROM PUBLIC,authenticated;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
CREATE FUNCTION public.p6one_authorization_decision(p_tenant uuid,p_module text,p_permission text,p_scope text,p_scope_id uuid) RETURNS jsonb
LANGUAGE sql STABLE AS $fixture$
 SELECT CASE WHEN p_module<>'finance' OR p_scope<>'finance.margins' OR p_scope_id IS DISTINCT FROM p_tenant
   THEN jsonb_build_object('allowed',false,'source','scope')
 WHEN EXISTS(SELECT FROM public.fixture_exact_finance_authorities g WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
  AND g.permission_key=p_permission AND g.scope_key=p_scope AND g.scope_id=p_scope_id AND g.effect='deny')
   THEN jsonb_build_object('allowed',false,'source','explicit_deny')
 WHEN EXISTS(SELECT FROM public.fixture_exact_finance_authorities g WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
  AND g.permission_key=p_permission AND g.scope_key=p_scope AND g.scope_id=p_scope_id AND g.effect='allow')
   THEN jsonb_build_object('allowed',true,'source','grant')
 ELSE jsonb_build_object('allowed',false,'source','scope') END
$fixture$;
CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $fixture$
 SELECT public.is_organization_member(p_tenant) AND p_scope='finance.margins' AND p_action IN ('view','edit')
  AND current_setting('fixture.finance_legacy',true)='allowed'
$fixture$;

ALTER TABLE public.project_projects ADD COLUMN currency text DEFAULT 'EUR';
CREATE TABLE public.finance_expense_reports(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,status text,archived_at timestamptz,
 finance_approved_at timestamptz,finance_approved_by uuid,manager_approved_by uuid);
CREATE TABLE public.finance_expense_items(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,report_id uuid,currency text,
 expense_date date,amount_excluding_tax numeric,archived_at timestamptz);
CREATE TABLE p6one_finance_expense.line_evidence(organization_id uuid,report_id uuid,line_id uuid,document_id uuid,version_id uuid,abandoned_at timestamptz);
CREATE FUNCTION p6one_finance_expense.allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION p6one_finance_expense.workflow_finance_proof(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.p6one_project_time_cost_projection(uuid,uuid,date,text) RETURNS jsonb LANGUAGE sql STABLE
 AS $$ SELECT '{"buckets":[]}'::jsonb $$;
\ir finance-project-cost-sources.sql

\ir finance-source-margins-authority.sql
CREATE OR REPLACE FUNCTION p6one_finance_closure.source_evidence_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;

SELECT set_config('fixture.actor','00000000-0000-0000-0000-000000000011',false),set_config('fixture.aal','aal2',false),
 set_config('fixture.session','00000000-0000-0000-0000-000000000022',false),set_config('fixture.action','all',false),
 set_config('fixture.finance_legacy','none',false);
DO $proof$
DECLARE t uuid:='00000000-0000-0000-0000-000000000001'; p uuid:='00000000-0000-0000-0000-000000000101';
 m date:='2026-04-01'; other uuid:='00000000-0000-0000-0000-000000000002';
BEGIN
 IF p6one_finance_closure.source_margins_allowed(t,'READ') THEN
  RAISE EXCEPTION 'Main Finance role opened a precise submodule'; END IF;
 INSERT INTO public.fixture_exact_finance_authorities VALUES
 (t,auth.uid(),'READ','finance.margins',t,'allow'),(t,auth.uid(),'WRITE','finance.margins',t,'allow');
 IF p6one_finance_closure.source_margins_allowed(t,'READ') THEN
  RAISE EXCEPTION 'Unregistered submodule opened a precise resource'; END IF;
 INSERT INTO public.canonical_scope_registry VALUES('finance.margins',true);
 IF NOT p6one_finance_closure.source_margins_allowed(t,'READ') OR NOT p6one_finance_closure.source_margins_allowed(t,'WRITE')
 OR p6one_finance_closure.source_margins_allowed(t,'APPROVE') THEN
  RAISE EXCEPTION 'Exact input failed or WRITE implied APPROVE'; END IF;
 IF public.p6one_finance_source_evidence(t,'list','operating_statement',m)->>'canReserve' IS DISTINCT FROM 'true'
 OR public.p6one_finance_operating_statement(t,m,'get')->>'canPrepare' IS DISTINCT FROM 'true'
 OR public.p6one_finance_operating_statement(t,m,'get')#>>'{draft,canAttest}' IS NOT NULL
 OR public.p6one_finance_purchase_cutoff(t,m,'list')->>'canPrepare' IS DISTINCT FROM 'true'
 OR public.p6one_finance_project_cost_sources(t,p,m)->>'projectId' IS DISTINCT FROM p::text
 THEN RAISE EXCEPTION 'Exact authority failed at a product consumer'; END IF;
 PERFORM set_config('fixture.project','denied',false);
 BEGIN
  PERFORM public.p6one_finance_project_cost_sources(t,p,m);
  RAISE EXCEPTION 'Exact submodule extended the project scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.project','allowed',false);
 IF p6one_finance_closure.source_margins_allowed(other,'WRITE') THEN RAISE EXCEPTION 'Intertenant access'; END IF;
 PERFORM set_config('fixture.aal','aal1',false);
 IF p6one_finance_closure.source_margins_allowed(t,'READ') THEN RAISE EXCEPTION 'AAL1 access'; END IF;
 PERFORM set_config('fixture.aal','aal2',false);
 INSERT INTO public.platform_access_grants VALUES(t,auth.uid(),NULL,'finance','deny','active',NULL,NULL,now(),NULL,
  ARRAY['finance.margins'],ARRAY['edit']);
 IF p6one_finance_closure.source_margins_allowed(t,'WRITE') OR NOT p6one_finance_closure.source_margins_allowed(t,'READ') THEN
  RAISE EXCEPTION 'Legacy explicit action restriction was not respected'; END IF;
 DELETE FROM public.platform_access_grants;
 INSERT INTO public.fixture_exact_finance_authorities VALUES (t,auth.uid(),'WRITE','finance.margins',t,'deny');
 PERFORM set_config('fixture.finance_legacy','allowed',false);
 IF p6one_finance_closure.source_margins_allowed(t,'WRITE') THEN RAISE EXCEPTION 'Allow bypassed explicit canonical refusal'; END IF;
 DELETE FROM public.fixture_exact_finance_authorities WHERE permission_key='WRITE';
 IF NOT p6one_finance_closure.source_margins_allowed(t,'WRITE') THEN RAISE EXCEPTION 'Legacy exact scope could not continue'; END IF;
 DELETE FROM public.fixture_exact_finance_authorities;
END
$proof$;

\ir finance-source-margins-authority-disable.sql
DO $rollback$
BEGIN
 IF NOT p6one_finance_closure.source_margins_allowed('00000000-0000-0000-0000-000000000001','READ')
 THEN RAISE EXCEPTION 'Rollback did not restore the former guard'; END IF;
END
$rollback$;
SELECT 'FINANCE_SOURCE_AUTHORITY_EXACT_REQUIRED_AAL2_ACTION_OBJECT_LEGACY_DENIAL_OK';
