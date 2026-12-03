\set ON_ERROR_STOP on
\ir admin-access-delegation.test.pg.sql
\ir admin-canonical-audit-truncate-acl.sql
\ir admin-access-delegation.sql

\set planning '50000000-0000-4000-8000-000000000067'
\set another_planning '50000000-0000-4000-8000-000000000068'
ALTER TABLE public.project_projects ADD COLUMN archived_at timestamptz;
ALTER TABLE public.project_projects ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.project_projects TO authenticated;
CREATE POLICY planning_project_read ON public.project_projects FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'projects','READ','project',id));
INSERT INTO public.project_projects(id,organization_id) VALUES (:'planning',:'org'),(:'another_planning',:'org');
CREATE TABLE public.project_tasks(id integer PRIMARY KEY,organization_id uuid,project_id uuid);
CREATE TABLE public.project_dependencies(LIKE public.project_tasks INCLUDING ALL);
DO $fixture$
DECLARE relation text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['project_tasks','project_dependencies'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation);
  EXECUTE format('GRANT SELECT, INSERT ON public.%I TO authenticated',relation);
  EXECUTE format('CREATE POLICY planning_read ON public.%I FOR SELECT TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''READ'',''project'',project_id))',relation);
  EXECUTE format('CREATE POLICY planning_read_limit ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''READ'',''project'',project_id))',relation);
  EXECUTE format('CREATE POLICY planning_write ON public.%I FOR ALL TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''WRITE'',''project'',project_id)) WITH CHECK (public.p6one_authorize(organization_id,''projects'',''WRITE'',''project'',project_id))',relation);
  EXECUTE format('CREATE POLICY planning_insert_limit ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.p6one_authorize(organization_id,''projects'',''WRITE'',''project'',project_id))',relation);
 END LOOP;
END
$fixture$;
INSERT INTO public.project_tasks VALUES (61,:'org',:'planning'),(62,:'org',:'another_planning'),
 (63,:'outside',:'cross_project'),(64,:'org',:'project');
INSERT INTO public.project_dependencies SELECT * FROM public.project_tasks;
CREATE TEMP TABLE preexisting_planning_policies AS
 SELECT p.polrelid,p.polname,p.polcmd,p.polpermissive,p.polroles,
   pg_get_expr(p.polqual,p.polrelid) AS qual,pg_get_expr(p.polwithcheck,p.polrelid) AS withcheck
 FROM pg_policy p WHERE p.polrelid IN ('public.project_tasks'::regclass,'public.project_dependencies'::regclass);
CREATE TEMP TABLE preexisting_delegation_definitions AS
 SELECT p.oid,md5(pg_get_functiondef(p.oid)) AS signature
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='p6one_admin_access_delegation';

\ir admin-planning-project-delegation.sql
SELECT public.assert_case(NOT EXISTS (
 SELECT FROM preexisting_planning_policies old JOIN pg_policy p USING (polrelid,polname)
 WHERE old.polcmd<>'r'
   AND (old.qual,old.withcheck) IS DISTINCT FROM
       (pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))
),'legacy write policies unchanged');
SELECT public.assert_case(NOT has_function_privilege('anon','p6one_admin_access_delegation.planning_read(uuid,uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_admin_access_delegation.planning_read(uuid,uuid)','EXECUTE'),'scoped helper ACL');

SET ROLE authenticated;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SET fixture.aal='aal2';
SELECT public.assert_case((SELECT array_agg(id) FROM public.project_tasks)=ARRAY[64]
 AND (SELECT array_agg(id) FROM public.project_dependencies)=ARRAY[64],'legacy project-only read preserved');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation_options(:'org')->'options'
 @> '[{"module_key":"projects","permission_key":"READ","scope_key":"projects.planning"}]'::jsonb,
 'existing options lists the consumed WBS tuple');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture denies write','projects','WRITE','projects.planning',:'planning'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture wrong scope module','finance','READ','projects.planning',:'planning'),'22023');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture wrong tenant project','projects','READ','projects.planning',:'cross_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'member','Fixture scoped planning only','projects','READ','projects.planning',:'planning')
 ->>'id' AS planning_grant \gset

SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case((SELECT array_agg(id ORDER BY id) FROM public.project_tasks)=ARRAY[61,64]
 AND (SELECT array_agg(id ORDER BY id) FROM public.project_dependencies)=ARRAY[61,64]
 AND NOT EXISTS(SELECT FROM public.project_projects WHERE id=:'planning')
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'planning')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'planning')
 AND NOT public.p6one_authorize(:'org','finance','READ','project',:'planning'),
 'planning data only, no project master, other project, finance or write');
SELECT public.assert_throws(format('INSERT INTO public.project_tasks VALUES (71,%L,%L)',:'org',:'planning'),'42501');
SELECT public.assert_throws(format('INSERT INTO public.project_dependencies VALUES (71,%L,%L)',:'org',:'planning'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_case((SELECT array_agg(id) FROM public.project_tasks)=ARRAY[64],'AAL2 is required for WBS-only reads');
SET fixture.aal='aal2';
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'member','projects','READ','project',:'planning','deny',statement_timestamp());
SET ROLE authenticated;
SELECT public.assert_case((SELECT array_agg(id) FROM public.project_tasks)=ARRAY[64],'general project deny cannot be bypassed');
RESET ROLE;
UPDATE public.canonical_access_grants SET scope_key='projects.planning' WHERE organization_id=:'org'
 AND user_id=:'member' AND scope_id=:'planning' AND effect='deny';
SET ROLE authenticated;
SELECT public.assert_case((SELECT array_agg(id) FROM public.project_tasks)=ARRAY[64],'exact planning deny cannot be bypassed');
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE organization_id=:'org'
 AND user_id=:'member' AND scope_id=:'planning' AND effect='deny';

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'member')->'grant_ids' @> jsonb_build_array(:'planning_grant'::uuid),
 'existing generic management sees the scoped grant');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'planning_grant','Fixture targeted revoke')->>'revoked_at' IS NOT NULL,
 'same generic revoke command');
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case((SELECT array_agg(id) FROM public.project_tasks)=ARRAY[64],'revocation closes planning read');
RESET ROLE;

\ir admin-planning-project-delegation-rollback.sql
SELECT public.assert_case(NOT EXISTS(
 SELECT FROM preexisting_delegation_definitions WHERE md5(pg_get_functiondef(oid)) IS DISTINCT FROM signature
) AND NOT EXISTS(
 SELECT FROM preexisting_planning_policies old JOIN pg_policy p USING (polrelid,polname)
 WHERE (old.qual,old.withcheck) IS DISTINCT FROM (pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid))
) AND EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'planning_grant')
 AND EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='projects.planning')
 AND (SELECT count(*) FROM public.canonical_audit_events)=6,
 'rollback restores function and policy bodies, retains grant identity and audit');
\echo ADMIN_PLANNING_SUBMODULE_ISOLATED_PASS
