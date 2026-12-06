\set ON_ERROR_STOP on
-- Run in a new PostgreSQL 17 database. Supply budget_fixture from the original
-- budget PG test up to its first migration include, and live_catalog containing
-- the five definitions pinned by the candidate preflight. Use synthetic data only.
\ir :budget_fixture
SET check_function_bodies=off;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE SCHEMA p6one_admin_invite_claim;
CREATE TABLE public.canonical_scope_registry (scope_key text PRIMARY KEY,fr_label text,resource_bound boolean);
CREATE TABLE public.canonical_module_registry (module_key text PRIMARY KEY,active boolean);
CREATE TABLE public.canonical_permission_registry (permission_key text PRIMARY KEY);
INSERT INTO public.canonical_scope_registry VALUES ('project','Projet',true);
INSERT INTO public.canonical_module_registry VALUES ('finance',true);
INSERT INTO public.canonical_permission_registry VALUES ('READ'),('WRITE'),('APPROVE');
CREATE TABLE public.canonical_access_grants (
 id uuid DEFAULT gen_random_uuid(), organization_id uuid, user_id uuid, created_by uuid,
 module_key text,permission_key text,scope_key text,scope_id uuid,effect text,
 starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.platform_access_grants (
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,
 suspended_at timestamptz,archived_at timestamptz,starts_at timestamptz,ends_at timestamptz,
 submodule_keys text[],action_keys text[],permission_matrix jsonb,access_level text);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT current_setting('fixture.unbound',true) IS DISTINCT FROM 'yes'$$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.finance_licensed',true) IS DISTINCT FROM 'no' AND ($4='tenant' AND $2='finance' OR $2='projects' AND $4='project' AND $3='READ' AND $5::text=current_setting('fixture.project',true)
  OR $2='finance' AND $4='finance.margins' AND EXISTS (
   SELECT FROM public.canonical_access_grants g WHERE g.organization_id=$1 AND g.user_id=auth.uid()
    AND g.module_key=$2 AND g.permission_key=$3 AND g.scope_key=$4 AND g.scope_id=$5 AND g.effect='allow'
    AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()))
$$;
CREATE FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid)
RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT '{"source":"scope"}'::jsonb$$;
\ir :live_catalog
\ir finance-budget-history.sql
\ir finance-budget-canonical-authority.sql
INSERT INTO canonical_access_grants(organization_id,user_id,created_by,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
SELECT '10000000-0000-0000-0000-000000000001',actor,'10000000-0000-0000-0000-000000000013','finance',permission,
 'finance.margins','10000000-0000-0000-0000-000000000073','allow',now()-interval '1 minutes',now()+interval '20 minutes'
FROM (VALUES ('10000000-0000-0000-0000-000000000011'::uuid,'READ'),('10000000-0000-0000-0000-000000000011'::uuid,'WRITE'),
 ('10000000-0000-0000-0000-000000000012'::uuid,'READ'),('10000000-0000-0000-0000-000000000012'::uuid,'APPROVE')) i(actor,permission);
SET ROLE authenticated;
DO $workflow$
DECLARE
 v_org uuid:='10000000-0000-0000-0000-000000000001';
 v_project uuid:='10000000-0000-0000-0000-000000000073';
 v_author uuid:='10000000-0000-0000-0000-000000000011';
 v_approver uuid:='10000000-0000-0000-0000-000000000012';
 v_receipt jsonb;
BEGIN
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.project',v_project::text,true);
 PERFORM set_config('fixture.actor',v_author::text,true);
 IF public.p6one_finance_budget_history(v_org,v_project)->'canPrepare' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'No prepare'; END IF;
 v_receipt:=public.p6one_finance_budget_version_command(v_org,v_project,'prepare',0,0,'2026-03-01',25000);
 IF v_receipt->>'status' IS DISTINCT FROM 'draft' OR v_receipt->>'auditId' IS NULL THEN RAISE EXCEPTION 'Initial preparation failed'; END IF;
 BEGIN
  PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'approve',1,1,NULL,NULL);
  RAISE EXCEPTION 'Self approval accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor',v_approver::text,true);
 IF public.p6one_finance_budget_history(v_org,v_project)#>'{draft,canApprove}' IS DISTINCT FROM 'true'
 OR public.p6one_finance_budget_history(v_org,v_project)#>'{draft,canEdit}' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Independent approver capabilities incorrect'; END IF;
 v_receipt:=public.p6one_finance_budget_version_command(v_org,v_project,'approve',1,1,NULL,NULL);
 IF v_receipt->>'status' IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'Independent approval failed'; END IF;
 BEGIN
  PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'prepare',1,0,'2026-04-01',27500);
  RAISE EXCEPTION 'Approval also allowed write';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_finance_budget_history('10000000-0000-0000-0000-000000000002',v_project);
  RAISE EXCEPTION 'Foreign organization accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.finance_licensed','no',true);
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_org,v_project);
  RAISE EXCEPTION 'Missing entitlement accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.finance_licensed','yes',true);
 PERFORM set_config('fixture.unbound','yes',true);
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_org,v_project);
  RAISE EXCEPTION 'Membership provenance not checked';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.unbound','no',true);
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_org,v_project);
  RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$workflow$;
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=now();
\ir finance-budget-canonical-authority-rollback.sql
DO $rollback$
BEGIN
 IF md5(pg_get_functiondef('p6one_finance_period.budget_history_actor(uuid,uuid)'::regprocedure))<>'7adbdef0741e3cb0fd3d0c6bccf9f5b8'
 OR md5(pg_get_functiondef('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)'::regprocedure))<>'b8d85c17f0fb1fc73a8a9a44c494cb6c'
 OR (SELECT count(*) FROM public.canonical_audit_events)<>2 THEN RAISE EXCEPTION 'Rollback altered the source'; END IF;
END
$rollback$;
SELECT 'FINANCE_BUDGET_CANONICAL_AUTHORITY_OK';