\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_finance_period;
CREATE SCHEMA p6one_session_read;
GRANT USAGE ON SCHEMA p6one_finance_period TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 'SELECT coalesce(current_setting(''fixture.actor'',true),''10000000-0000-0000-0000-000000000011'')::uuid';
CREATE FUNCTION public.is_organization_member(p_org uuid) RETURNS boolean LANGUAGE sql STABLE AS
 'SELECT p_org=''10000000-0000-0000-0000-000000000001''';
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS void LANGUAGE plpgsql AS $guard$
BEGIN
 IF current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2' THEN RAISE insufficient_privilege; END IF;
END
$guard$;
CREATE FUNCTION p6one_finance_period.scope_allowed(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS
 'SELECT $2=''finance.margins'' AND $3 IN (''view'',''create'',''edit'') AND current_setting(''fixture.margins'',true)=''yes''';
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS
 'SELECT $2=''finance'' AND $3 IN (''READ'',''WRITE'',''APPROVE'') AND $4=''project'' AND current_setting(''fixture.project'',true)=$5::text';
CREATE TABLE public.project_projects (id uuid PRIMARY KEY,organization_id uuid NOT NULL,currency text,archived_at timestamptz);
CREATE TABLE public.project_baselines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,project_id uuid NOT NULL,
 version integer NOT NULL,baseline_date date NOT NULL,budget_amount numeric,approved_at timestamptz,snapshot jsonb,
 label text NOT NULL DEFAULT 'Legacy',status text NOT NULL DEFAULT 'draft',UNIQUE(organization_id,project_id,version));
CREATE TABLE public.canonical_audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_user_id uuid,
 organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
ALTER TABLE public.project_baselines ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.project_baselines TO authenticated;
INSERT INTO public.project_projects VALUES
 ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR',NULL),
 ('10000000-0000-0000-0000-000000000072','10000000-0000-0000-0000-000000000002','GBP',NULL);
INSERT INTO public.project_projects VALUES ('10000000-0000-0000-0000-000000000073','10000000-0000-0000-0000-000000000001','EUR',NULL);
INSERT INTO public.project_baselines(id,organization_id,project_id,version,baseline_date,budget_amount,approved_at,snapshot)
 SELECT gen_random_uuid(),'10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000071',
  version,date '2026-01-01',CASE version WHEN 101 THEN 0 ELSE 1250 END,
  CASE version WHEN 102 THEN NULL ELSE timestamptz '2026-01-02T10:00:00Z' END,
  '{"private_note":"not part of publication"}'::jsonb
 FROM generate_series(1,102) version;
INSERT INTO public.project_baselines(id,organization_id,project_id,version,baseline_date,budget_amount,approved_at,snapshot) VALUES
 (gen_random_uuid(),'10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000071',
  999,date '2026-01-01',999,timestamptz '2026-01-02','{}');
\ir finance-budget-history.sql
SET ROLE authenticated;
DO $proof$
DECLARE
 v_org uuid:='10000000-0000-0000-0000-000000000001';
 v_other uuid:='10000000-0000-0000-0000-000000000002';
 v_project uuid:='10000000-0000-0000-0000-000000000071';
 v_result jsonb;
BEGIN
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.margins','yes',true);
 PERFORM set_config('fixture.project',v_project::text,true);
 v_result:=public.p6one_finance_budget_history(v_org,v_project);
 IF v_result->>'currency' IS DISTINCT FROM 'EUR' OR v_result->>'truncated' IS DISTINCT FROM 'true'
 OR jsonb_array_length(v_result->'versions')<>100
 OR v_result#>>'{versions,0,version}' IS DISTINCT FROM '101' OR v_result#>>'{versions,0,budget}' IS DISTINCT FROM '0'
 OR v_result#>>'{versions,99,version}' IS DISTINCT FROM '2'
 OR v_result::text LIKE '%private_note%' OR (SELECT count(*) FROM public.project_baselines)<>0 THEN
  RAISE EXCEPTION 'Projection, coverage or source RLS incorrect';
 END IF;
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_other,v_project); RAISE EXCEPTION 'Foreign organization accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.project','10000000-0000-0000-0000-000000000072',true);
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_org,v_project); RAISE EXCEPTION 'Unapproved project access accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.project',v_project::text,true);
 PERFORM set_config('fixture.margins','no',true);
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_org,v_project); RAISE EXCEPTION 'Margins guard ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.margins','yes',true);
 PERFORM set_config('fixture.aal','aal1',true);
 BEGIN
  PERFORM public.p6one_finance_budget_history(v_org,v_project); RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('anon','public.p6one_finance_budget_history(uuid,uuid)','EXECUTE')
    OR has_function_privilege('service_role','p6one_finance_period.read_budget_history(uuid,uuid)','EXECUTE') THEN
  RAISE EXCEPTION 'Unexpected execution privilege';
 END IF;
END
$proof$;
DO $workflow$
DECLARE
 v_org uuid:='10000000-0000-0000-0000-000000000001';
 v_project uuid:='10000000-0000-0000-0000-000000000073';
 v_author uuid:='10000000-0000-0000-0000-000000000011';
 v_approver uuid:='10000000-0000-0000-0000-000000000012';
 v_receipt jsonb;
 v_history jsonb;
BEGIN
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.margins','yes',true);
 PERFORM set_config('fixture.project',v_project::text,true);
 PERFORM set_config('fixture.actor',v_author::text,true);
 v_receipt:=public.p6one_finance_budget_version_command(v_org,v_project,'prepare',0,0,'2026-03-01',25000);
 IF v_receipt->>'status' IS DISTINCT FROM 'draft' OR v_receipt->>'auditId' IS NULL THEN RAISE EXCEPTION 'Initial preparation failed'; END IF;
 IF public.p6one_finance_budget_history(v_org,v_project)#>>'{draft,canEdit}' IS DISTINCT FROM 'true'
 OR public.p6one_finance_budget_history(v_org,v_project)#>>'{draft,canApprove}' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Draft owner capabilities incorrect'; END IF;
 BEGIN
  PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'approve',1,1,NULL,NULL);
  RAISE EXCEPTION 'Self approval accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor',v_approver::text,true);
 IF public.p6one_finance_budget_history(v_org,v_project)#>>'{draft,canApprove}' IS DISTINCT FROM 'true'
 OR public.p6one_finance_budget_history(v_org,v_project)#>>'{draft,canEdit}' IS DISTINCT FROM 'false' THEN
  RAISE EXCEPTION 'Independent approver capabilities incorrect'; END IF;
 v_receipt:=public.p6one_finance_budget_version_command(v_org,v_project,'approve',1,1,NULL,NULL);
 IF v_receipt->>'status' IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'Independent approval failed'; END IF;
 PERFORM set_config('fixture.actor',v_author::text,true);
 BEGIN
  PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'prepare',1,0,'2026-02-01',27000);
  RAISE EXCEPTION 'A revision with an older effective date was accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'prepare',1,0,'2026-04-01',27000);
 PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'prepare',2,1,'2026-04-01',27500);
 PERFORM set_config('fixture.actor',v_approver::text,true);
 BEGIN
  PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'approve',2,1,NULL,NULL);
  RAISE EXCEPTION 'Stale budget revision accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 PERFORM public.p6one_finance_budget_version_command(v_org,v_project,'approve',2,2,NULL,NULL);
 v_history:=public.p6one_finance_budget_history(v_org,v_project);
 IF v_history#>>'{versions,0,budget}' IS NULL OR (v_history#>>'{versions,0,budget}')::numeric<>275
 OR (v_history#>>'{versions,1,budget}')::numeric<>250 OR jsonb_array_length(v_history->'versions')<>2
 OR v_history->>'draft' IS NOT NULL THEN RAISE EXCEPTION 'Approved history was overwritten or incomplete'; END IF;
END
$workflow$;
RESET ROLE;
\ir finance-budget-history-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_finance_budget_history(uuid,uuid)') IS NOT NULL
 OR (SELECT count(*) FROM public.project_baselines)<>105 OR (SELECT count(*) FROM public.canonical_audit_events)<>5 THEN RAISE EXCEPTION 'Rollback altered the source'; END IF;
END
$rollback$;
SELECT 'FINANCE_APPROVED_BUDGET_HISTORY_SCOPED_VERSIONS_ROLLBACK_OK';
