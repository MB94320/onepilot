\set ON_ERROR_STOP on
\ir admin-access-delegation.test.pg.sql
\ir admin-canonical-audit-truncate-acl.sql
\ir admin-access-delegation.sql

\set planning '50000000-0000-4000-8000-000000000067'
\set other_planning '50000000-0000-4000-8000-000000000068'
ALTER TABLE public.project_projects ADD COLUMN archived_at timestamptz, ADD COLUMN code text, ADD COLUMN name text;
ALTER TABLE public.project_projects ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.project_projects TO authenticated;
CREATE POLICY planning_project_read ON public.project_projects FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'projects','READ','project',id));
INSERT INTO public.project_projects(id,organization_id,code,name) VALUES
 (:'planning',:'org','T-001','Empty WBS'),(:'other_planning',:'org','T-002','Without delegation');
CREATE TABLE public.project_tasks(id uuid PRIMARY KEY,organization_id uuid,project_id uuid);
CREATE TABLE public.project_dependencies(LIKE public.project_tasks INCLUDING ALL);
DO $fixture$
DECLARE relation text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['project_tasks','project_dependencies'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',relation);
  EXECUTE format('CREATE POLICY planning_read ON public.%I FOR SELECT TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''READ'',''project'',project_id))',relation);
  EXECUTE format('CREATE POLICY planning_read_limit ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''READ'',''project'',project_id))',relation);
 END LOOP;
END
$fixture$;
\ir admin-planning-project-delegation.sql
\ir admin-planning-read-context.sql

SELECT public.assert_case(NOT has_function_privilege('anon','public.p6_planning_read_context(uuid,uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6_planning_read_context(uuid,uuid)','EXECUTE')
 AND has_function_privilege('authenticated','public.p6_planning_read_context(uuid,uuid)','EXECUTE'),'projection ACL');
SET ROLE authenticated;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.p6_admin_access_delegation(:'org','create',:'member','Fixture only WBS','projects','READ','projects.planning',:'planning')
 ->>'id' AS planning_grant \gset
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NULL,'delegator does not read a recipient projection');
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning')
 =jsonb_build_object('id',:'planning'::uuid,'code','T-001','name','Empty WBS')
 AND NOT EXISTS (SELECT FROM public.project_tasks)
 AND NOT EXISTS (SELECT FROM public.project_projects WHERE id=:'planning'),
 'exact metadata is available for an empty WBS, general project master is denied');
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'other_planning') IS NULL
 AND public.p6_planning_read_context(:'outside',:'planning') IS NULL,'undelegated project and other tenant denied');
SET fixture.aal='aal1';
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NULL,'AAL1 denied');
RESET ROLE;
INSERT INTO public.project_tasks VALUES ('70000000-0000-4000-8000-000000000001',:'org',:'planning'),
 ('70000000-0000-4000-8000-000000000002',:'org',:'project');
INSERT INTO public.project_dependencies SELECT * FROM public.project_tasks;
SET ROLE authenticated;
SET fixture.aal='aal2';
SELECT public.assert_case((SELECT count(*) FROM public.project_tasks)=2
 AND (SELECT count(*) FROM public.project_dependencies)=2
 AND (SELECT array_agg(t.project_id) FROM public.project_tasks t JOIN public.project_projects p ON p.id=t.project_id)=ARRAY[:'project'::uuid]
 AND (SELECT array_agg(d.project_id) FROM public.project_dependencies d JOIN public.project_projects p ON p.id=d.project_id)=ARRAY[:'project'::uuid],
 'standard workspace inner joins preserve old projects and skip WBS-only tasks and dependencies');
RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE id=:'planning';
SET ROLE authenticated;
SET fixture.aal='aal2';
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NULL,'archived project denied');
RESET ROLE;
UPDATE public.project_projects SET archived_at=NULL WHERE id=:'planning';
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE id=:'planning_grant';
SET ROLE authenticated;
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NULL,'revoked delegation denied');
RESET ROLE;
\ir admin-planning-read-context-rollback.sql
SELECT public.assert_case(to_regprocedure('public.p6_planning_read_context(uuid,uuid)') IS NULL
 AND to_regprocedure('p6one_admin_access_delegation.planning_read(uuid,uuid)') IS NOT NULL
 AND EXISTS (SELECT FROM public.canonical_access_grants WHERE id=:'planning_grant'),'rollback preserves first activation, grant and audit');
\echo ADMIN_PLANNING_READ_CONTEXT_ISOLATED_PASS