\set ON_ERROR_STOP on
-- Run in an isolated PostgreSQL 17 database. admin_producer_fixture is the
-- F16 test setup with its first source-test include removed, up to installation
-- of finance-operating-author-delegation.sql. live_expense holds the three
-- deployed definitions pinned by the F21 migration preflight.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_verified_tenant_admin;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_billing_drafts;
CREATE SCHEMA p6one_finance_closure;
CREATE SCHEMA p6one_finance_expense;
CREATE TABLE public.organizations(id uuid PRIMARY KEY);
INSERT INTO public.organizations VALUES ('00000000-0000-0000-0000-000000000001');
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,resource_bound boolean);
CREATE TABLE public.canonical_audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
CREATE TABLE public.hr_employees (id uuid,user_id uuid,organization_id uuid,is_active boolean,manager_employee_id uuid);
CREATE TABLE public.finance_expense_reports(id uuid,organization_id uuid);
ALTER TABLE public.finance_expense_reports ENABLE ROW LEVEL SECURITY;
CREATE TABLE p6one_finance_expense.workflow_receipts (audit_id bigint);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.actor',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF $1 AND current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN RAISE insufficient_privilege; END IF;
 RETURN nullif(current_setting('fixture.session',true),'')::uuid;
END
$$;
CREATE FUNCTION public.is_organization_member(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='00000000-0000-0000-0000-000000000001'
$$;
CREATE FUNCTION p6one_verified_tenant_admin.active_platform_principal() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT auth.uid()='00000000-0000-0000-0000-000000000012'::uuid
$$;
CREATE FUNCTION p6one_finance_expense.project_visible(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)
 RETURNS jsonb LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
SET check_function_bodies=off;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_permission text,p_scope text DEFAULT 'tenant',p_id uuid DEFAULT NULL)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant)
 AND (p6one_verified_tenant_admin.active_platform_principal() OR p_scope='tenant'
  OR (p_scope='finance.cash' AND p_id IS NULL) -- The legacy NULL grant still must not authorize cash.
  OR EXISTS(SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
    AND (g.module_key,g.permission_key,g.scope_key,g.scope_id)=(p_module,p_permission,p_scope,p_id)
    AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()))
$$;
\ir :admin_producer_fixture
SET check_function_bodies=off;
\ir :live_expense
\ir finance-expense-treasury-read.sql
SELECT 'TREASURY_READER_PREDECESSOR_MD5' AS anchor,
 md5(pg_get_functiondef('public.p6one_finance_treasury_reimbursements(uuid,date,date)'::regprocedure)) AS digest;
\ir finance-expense-settlement-authority.sql
SET check_function_bodies=on;

\set reviewer '00000000-0000-0000-0000-000000000013'
\set reviewer_employee '00000000-0000-0000-0000-000000000017'
\set treasury_employee '00000000-0000-0000-0000-000000000018'
\set manager_user '00000000-0000-0000-0000-000000000014'
\set manager_employee '00000000-0000-0000-0000-000000000015'
\set claimant_user '00000000-0000-0000-0000-000000000016'
\set claimant_employee '00000000-0000-0000-0000-000000000019'
INSERT INTO public.canonical_permission_registry VALUES ('VALIDATE');
INSERT INTO public.organization_members(organization_id,user_id,role,starts_at) VALUES
 (:'tenant',:'reviewer','manager',now()-interval '1 hour');
INSERT INTO public.hr_employees VALUES
 (:'reviewer_employee',:'reviewer',:'tenant',true,NULL),
 (:'treasury_employee',:'author',:'tenant',true,NULL),
 (:'manager_employee',:'manager_user',:'tenant',true,NULL),
 (:'claimant_employee',:'claimant_user',:'tenant',true,:'manager_employee');

SELECT set_config('fixture.actor',:'actor',false),set_config('fixture.session',:'actor_session',false),set_config('fixture.aal','aal2',false);
DO $create$
DECLARE
 v_tenant uuid:='00000000-0000-0000-0000-000000000001';
 v_reviewer uuid:='00000000-0000-0000-0000-000000000013';
 v_treasury uuid:='00000000-0000-0000-0000-000000000011';
BEGIN
 IF jsonb_array_length(p6one_admin_access_delegation.tenant_submodule_offer(v_tenant,v_reviewer,'finance.expenses',v_tenant)->'options')<>3
 OR jsonb_array_length(p6one_admin_access_delegation.tenant_submodule_offer(v_tenant,v_treasury,'finance.expenses',v_tenant)->'options')<>2
 OR jsonb_array_length(p6one_admin_access_delegation.tenant_submodule_offer(v_tenant,v_treasury,'finance.cash',v_tenant)->'options')<>1
 THEN RAISE EXCEPTION 'Invalid expense/cash offers'; END IF;
 PERFORM p6one_admin_access_delegation.operate(v_tenant,'create',v_reviewer,'Recette notes lecture', 'finance','READ','finance.expenses',v_tenant,NULL,now()+interval '10 minutes');
 PERFORM p6one_admin_access_delegation.operate(v_tenant,'create',v_reviewer,'Recette notes validation', 'finance','VALIDATE','finance.expenses',v_tenant,NULL,now()+interval '10 minutes');
 PERFORM p6one_admin_access_delegation.operate(v_tenant,'create',v_treasury,'Recette remboursement lecture', 'finance','READ','finance.expenses',v_tenant,NULL,now()+interval '10 minutes');
 PERFORM p6one_admin_access_delegation.operate(v_tenant,'create',v_treasury,'Recette remboursement constat', 'finance','WRITE','finance.cash',v_tenant,NULL,now()+interval '10 minutes');
 IF NOT p6one_finance_expense.treasury_scope_allowed(v_tenant) THEN RAISE EXCEPTION 'Founder access regressed'; END IF;
END
$create$;

SELECT set_config('fixture.actor',:'reviewer',false);
DO $review$
DECLARE v_tenant uuid:='00000000-0000-0000-0000-000000000001';
BEGIN
 IF p6one_finance_expense.allowed(v_tenant,'VALIDATE') IS NOT TRUE
 OR p6one_finance_expense.allowed(v_tenant,'READ') IS NOT TRUE
 OR p6one_finance_expense.treasury_scope_allowed(v_tenant) IS TRUE
 THEN RAISE EXCEPTION 'Finance validation leaked Treasury or did not use the exact grant'; END IF;
END
$review$;
SELECT set_config('fixture.actor',:'author',false);
DO $cash$
DECLARE
 v_tenant uuid:='00000000-0000-0000-0000-000000000001';
 v_other uuid:='00000000-0000-0000-0000-000000000002';
 v_treasury uuid:='00000000-0000-0000-0000-000000000011';
 v_treasury_employee uuid:='00000000-0000-0000-0000-000000000018';
 v_claimant_user uuid:='00000000-0000-0000-0000-000000000016';
 v_claimant_employee uuid:='00000000-0000-0000-0000-000000000019';
 v_manager_employee uuid:='00000000-0000-0000-0000-000000000015';
BEGIN
 IF p6one_finance_expense.allowed(v_tenant,'VALIDATE') IS TRUE
 OR p6one_finance_expense.treasury_scope_allowed(v_tenant) IS NOT TRUE
 OR p6one_finance_expense.treasury_scope_allowed(v_other) IS TRUE
 OR p6one_finance_expense.workflow_treasury_allowed(v_tenant,v_treasury_employee,v_treasury,
    v_claimant_employee,v_claimant_user,v_manager_employee,v_manager_employee) IS NOT TRUE
 OR p6one_finance_expense.workflow_treasury_allowed(v_tenant,v_treasury_employee,v_treasury,
    v_claimant_employee,v_claimant_user,v_treasury_employee,v_treasury_employee) IS TRUE
 THEN RAISE EXCEPTION 'Cash scope or separation of identities drifted'; END IF;
 PERFORM set_config('fixture.aal','aal1',false);
 IF p6one_finance_expense.treasury_scope_allowed(v_tenant) IS TRUE THEN RAISE EXCEPTION 'AAL1 accepted'; END IF;
 PERFORM set_config('fixture.aal','aal2',false);
 INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES(v_tenant,v_treasury,'finance','READ','tenant',v_tenant,'deny',now()-interval '1 minute');
 IF p6one_finance_expense.treasury_scope_allowed(v_tenant) IS TRUE THEN RAISE EXCEPTION 'Explicit deny bypassed'; END IF;
 DELETE FROM public.canonical_access_grants WHERE effect='deny';
 UPDATE public.canonical_access_grants SET ends_at=now()-interval '1 minute' WHERE scope_key='finance.cash';
 IF p6one_finance_expense.treasury_scope_allowed(v_tenant) IS TRUE THEN RAISE EXCEPTION 'Expired cash grant accepted'; END IF;
END
$cash$;

SELECT set_config('fixture.actor',:'actor',false);
SELECT p6one_admin_access_delegation.operate(:'tenant','revoke',id,'Retrait qualification de validation',NULL,NULL,NULL,NULL,NULL,NULL)
 FROM public.canonical_access_grants WHERE permission_key='VALIDATE' AND scope_key='finance.expenses';
\ir finance-expense-settlement-authority-rollback.sql
DO $rollback$
BEGIN
 IF p6one_admin_access_delegation.supported('finance','WRITE','finance.cash')
 OR p6one_admin_access_delegation.supported('finance','VALIDATE','finance.expenses')
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)'::regprocedure))<>'d1d633e41596e0303c6490250473ee09'
 OR md5(pg_get_functiondef('p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)'::regprocedure))<>'a4fbffc4efd5afe4533428a321bd4d50'
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.access_delegation.create')<>4
 THEN RAISE EXCEPTION 'Rollback removed an audit or changed the predecessor'; END IF;
END
$rollback$;
SELECT 'FINANCE_EXPENSE_EXACT_VALIDATION_TREASURY_DELEGATION_OK';
