\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA p6one_delivery;
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid,status text,
 project_manager_employee_id uuid,sponsor_employee_id uuid);
CREATE TABLE public.project_tasks(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,
 assignee_employee_id uuid,archived_at timestamptz);
CREATE TABLE public.project_staffing_assignments(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,
 employee_id uuid,assignment_status text);
CREATE TABLE public.hr_employees(id uuid PRIMARY KEY,organization_id uuid,first_name text,last_name text,is_active boolean);
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.project_actions(id uuid,organization_id uuid,project_id uuid,code text,title text,status text,archived_at timestamptz);
CREATE TABLE p6one_delivery.project_governance_versions(id uuid,organization_id uuid,project_id uuid,kind text,version int);
CREATE TABLE p6one_delivery.gate_reviews(id uuid,organization_id uuid,target_type text,target_id uuid,
 template_id uuid,decision text,score numeric,created_at timestamptz,reviewer_id uuid,economic_snapshot jsonb,revision int);
CREATE TABLE p6one_delivery.gate_templates(id uuid,kind text);

CREATE FUNCTION p6one_delivery.target_guard(p_tenant uuid,p_type text,p_project uuid,p_action text)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $fixture$
BEGIN
 IF p_type<>'project' OR p_tenant::text IS DISTINCT FROM current_setting('fixture.tenant',true)
  OR p_project::text IS DISTINCT FROM current_setting('fixture.project',true)
  OR (p_action<>'READ' AND p_action IS DISTINCT FROM current_setting('fixture.action',true))
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
END
$fixture$;
CREATE FUNCTION p6one_delivery.governance_snapshot(uuid,uuid) RETURNS jsonb
LANGUAGE sql AS $$ SELECT jsonb_build_object('project',jsonb_build_object('id',$2)); $$;
CREATE FUNCTION p6one_delivery.project_gate_snapshot(uuid,uuid,text) RETURNS jsonb
LANGUAGE sql AS $$ SELECT '{}'::jsonb; $$;
CREATE FUNCTION p6one_delivery.project_closeout_unresolved(uuid,uuid) RETURNS boolean
LANGUAGE sql AS $$ SELECT false; $$;
CREATE FUNCTION public.p6_project_record_detail(p_tenant uuid,p_project uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN RETURN p6one_delivery.governance_detail($1,$2); END $$;
REVOKE ALL ON FUNCTION public.p6_project_record_detail(uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p6_project_record_detail(uuid,uuid) TO authenticated;

\ir ../../../supabase/migrations/20261013210602_p6one_project_closeout_status_projection.sql
GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;
REVOKE ALL ON FUNCTION p6one_delivery.governance_detail(uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION p6one_delivery.governance_detail(uuid,uuid) TO authenticated;

\set tenant '10000000-0000-4000-8000-000000000001'
\set foreign_tenant '10000000-0000-4000-8000-000000000002'
\set project '20000000-0000-4000-8000-000000000001'
\set other_project '20000000-0000-4000-8000-000000000002'
INSERT INTO public.hr_employees
SELECT ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 CASE WHEN i=6 THEN :'foreign_tenant'::uuid ELSE :'tenant'::uuid END, 'Person',i::text,i<>8
FROM generate_series(1,8) i;
INSERT INTO public.project_projects VALUES
 (:'project',:'tenant','active','30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002'),
 (:'other_project',:'tenant','active','30000000-0000-4000-8000-000000000005',NULL);
INSERT INTO public.project_tasks VALUES
 ('40000000-0000-4000-8000-000000000001',:'tenant',:'project','30000000-0000-4000-8000-000000000003',NULL),
 ('40000000-0000-4000-8000-000000000002',:'tenant',:'project','30000000-0000-4000-8000-000000000007',statement_timestamp()),
 ('40000000-0000-4000-8000-000000000003',:'foreign_tenant',:'project','30000000-0000-4000-8000-000000000006',NULL);
INSERT INTO public.project_staffing_assignments VALUES
 ('50000000-0000-4000-8000-000000000001',:'tenant',:'project','30000000-0000-4000-8000-000000000004','active'),
 ('50000000-0000-4000-8000-000000000002',:'tenant',:'project','30000000-0000-4000-8000-000000000001','confirmed'),
 ('50000000-0000-4000-8000-000000000003',:'tenant',:'project','30000000-0000-4000-8000-000000000008','active'),
 ('50000000-0000-4000-8000-000000000004',:'tenant',:'project','30000000-0000-4000-8000-000000000007','cancelled');
INSERT INTO p6one_delivery.project_governance_versions VALUES
 ('60000000-0000-4000-8000-000000000001',:'tenant',:'project','KOM',1),
 ('60000000-0000-4000-8000-000000000002',:'tenant',:'other_project','KOM',1);

CREATE FUNCTION public.fixture_assert(passed boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF passed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %',msg; END IF; END $$;
CREATE FUNCTION public.fixture_denied(p_tenant uuid,p_project uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM public.p6_project_record_detail(p_tenant,p_project);
 RAISE EXCEPTION 'expected denial';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SET ROLE authenticated;
SET fixture.tenant='10000000-0000-4000-8000-000000000001';
SET fixture.project='20000000-0000-4000-8000-000000000001';
SET fixture.action='APPROVE';
SELECT public.p6_project_record_detail(:'tenant',:'project') AS before \gset
SELECT public.fixture_assert(jsonb_array_length(:'before'::jsonb->'people')=6,'old projection contains unlinked tenant people');
RESET ROLE;

\ir project-governance-people-scope.sql
SELECT public.fixture_assert(
 has_function_privilege('authenticated','public.p6_project_record_detail(uuid,uuid)','EXECUTE') AND
 NOT has_function_privilege('anon','public.p6_project_record_detail(uuid,uuid)','EXECUTE') AND
 NOT has_function_privilege('service_role','p6one_delivery.governance_detail(uuid,uuid)','EXECUTE') AND
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.hr_employees'::regclass),'existing ACL and RLS preserved');
SET ROLE authenticated;
SELECT public.p6_project_record_detail(:'tenant',:'project') AS after \gset
SELECT public.fixture_assert((:'after'::jsonb-'people')=(:'before'::jsonb-'people'),'other fields and action permissions identical');
SELECT public.fixture_assert(:'after'::jsonb->'people'='[
 {"id":"30000000-0000-4000-8000-000000000001","name":"Person 1"},
 {"id":"30000000-0000-4000-8000-000000000002","name":"Person 2"},
 {"id":"30000000-0000-4000-8000-000000000003","name":"Person 3"},
 {"id":"30000000-0000-4000-8000-000000000004","name":"Person 4"}
 ]'::jsonb,'manager, sponsor, WBS and staffing only, without duplicates');
SELECT public.fixture_assert(p6one_delivery.governance_detail(:'tenant',:'project')=:'after'::jsonb,
 'the directly executable underlying function is equally scoped');
SELECT public.fixture_denied(:'foreign_tenant',:'project');
SELECT public.fixture_denied(:'tenant',:'other_project');
RESET ROLE;
\ir project-governance-people-scope-rollback.sql
SET ROLE authenticated;
SELECT public.fixture_assert(public.p6_project_record_detail(:'tenant',:'project')=:'before'::jsonb,'rollback restores exact former projection');
RESET ROLE;
\echo PROJECT_GOVERNANCE_PEOPLE_SCOPE_ISOLATED_PASS
