\set ON_ERROR_STOP on
\ir admin-access-delegation-object-options.test.pg.sql
\ir admin-access-delegation-object-options.sql

-- Model columns from the canonical membership schema and use the real V5.1 resolver.
ALTER TABLE public.organization_members
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 ADD COLUMN module_keys text[] NOT NULL DEFAULT '{}';
CREATE TABLE public.canonical_role_registry(role_key text PRIMARY KEY,platform_role boolean NOT NULL);
INSERT INTO public.canonical_role_registry VALUES ('manager',false),('platform_founder',true);
INSERT INTO public.canonical_role_permissions VALUES
 ('manager','projects','READ'),('manager','finance','READ'),('manager','projects','WRITE'),('manager','projects','APPROVE');
\set role_project '50000000-0000-4000-8000-000000000057'
\set scheduled_project '50000000-0000-4000-8000-000000000058'
INSERT INTO public.project_projects VALUES (:'role_project',:'org'),(:'scheduled_project',:'org');
INSERT INTO public.fixture_finance_event VALUES (51,:'org',:'role_project'),(52,:'org',:'scheduled_project');
CREATE TABLE public.fixture_project_visible (id int,organization_id uuid,project_id uuid);
ALTER TABLE public.fixture_project_visible ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.fixture_project_visible TO authenticated;
CREATE POLICY role_assignment_read ON public.fixture_project_visible FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'projects','READ','project',project_id));
INSERT INTO public.fixture_project_visible VALUES (51,:'org',:'role_project'),(52,:'org',:'scheduled_project');
CREATE TEMP TABLE preexisting_role_decision AS SELECT md5(pg_get_functiondef(
 'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)) AS signature;
\ir admin-project-role-assignments.sql

SELECT public.assert_case(
 NOT has_function_privilege('anon','public.p6_admin_project_role_assignments(uuid,uuid)','EXECUTE') AND
 NOT has_function_privilege('service_role','public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)','EXECUTE') AND
 NOT has_table_privilege('authenticated','p6one_admin_project_roles.assignments','SELECT') AND
 NOT has_table_privilege('authenticated','p6one_admin_project_roles.assignments','INSERT') AND
 (SELECT relrowsecurity FROM pg_class WHERE oid='p6one_admin_project_roles.assignments'::regclass),'assignment ACL and RLS');

SET ROLE authenticated;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SET fixture.aal='aal2';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible) AND
 NOT EXISTS(SELECT FROM public.fixture_finance_event WHERE id=51),'scoped records were not already available');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignments(%L,%L)',:'org',:'member'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture admin cannot delegate this scope',:'role_project','manager'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture denied AAL',:'role_project','manager'),'42501');
SET fixture.aal='aal2';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'owner','Fixture protected owner',:'role_project','manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'founder','Fixture self assignment',:'role_project','manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture other tenant object',:'cross_project','manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture elevated profile',:'role_project','platform_founder'),'22023');

SELECT public.p6_admin_project_role_assignment(:'org','create',:'member','Fixture permanent project role',
 :'role_project','manager')->>'id' AS assignment_id \gset
SELECT public.assert_case(public.p6_admin_project_role_assignments(:'org',:'member')->'rows'->0->>'id'=:'assignment_id',
 'bounded list reads the persisted command receipt');
SELECT public.assert_case(public.p6_admin_project_role_assignments(:'org',:'member')->'rows'->0->>'status'='active'
 AND jsonb_array_length(public.p6_admin_project_role_assignments(:'org',:'member')->'rows'->0->'permissions')=2,'active role with two permissions only');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Fixture duplicate role',:'role_project','manager'),'22023');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','create',:'member','Fixture scheduled project role',
 :'scheduled_project','manager',statement_timestamp()+interval '1 day',statement_timestamp()+interval '2 days')->>'status'='scheduled',
 'scheduled role');

SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case(public.current_organization_role(:'org')='member'
 AND public.p6one_authorization_decision(:'org','projects','READ','project',:'role_project')->>'source'='additional_project_role'
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'role_project')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'role_project')
 AND NOT public.p6one_authorize(:'org','admin','ADMIN','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','finance','READ','project',:'cross_project'),'scoped role effective without principal elevation');
SELECT public.assert_case((SELECT array_agg(id) FROM public.fixture_project_visible)=ARRAY[51]
 AND (SELECT array_agg(id) FROM public.fixture_finance_event WHERE id IN (51,52))=ARRAY[51],'two real RLS policies and schedule');
SET fixture.aal='aal1';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'recipient requires AAL2');
SET fixture.aal='aal2';
RESET ROLE;

INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'member','finance','READ','tenant',NULL,'deny',statement_timestamp());
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_finance_event WHERE id=51)
 AND EXISTS(SELECT FROM public.fixture_project_visible WHERE id=51),'tenant veto wins without touching other module');
RESET ROLE;
UPDATE public.organization_members SET suspended_at=statement_timestamp() WHERE organization_id=:'org' AND user_id=:'member';
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'suspension closes assignment authority');
RESET ROLE;
UPDATE public.organization_members SET suspended_at=NULL,created_at=created_at+interval '1 second'
 WHERE organization_id=:'org' AND user_id=:'member';
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'replacement membership cannot inherit old role');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','revoke',:'assignment_id','Fixture targeted revocation')->>'status'='revoked',
 'revocation remains available after membership replacement');
RESET ROLE;
-- Restore the fixture membership identity. Revocation and expiry must independently close RLS.
UPDATE public.organization_members SET created_at=created_at-interval '1 second'
 WHERE organization_id=:'org' AND user_id=:'member';
UPDATE p6one_admin_project_roles.assignments SET starts_at=statement_timestamp()-interval '2 days',
 ends_at=statement_timestamp()-interval '1 day' WHERE project_id=:'scheduled_project';
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'revocation and server expiry close RLS');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM p6one_admin_project_roles.assignments)=2
 AND (SELECT count(*) FROM public.canonical_audit_events WHERE action_key LIKE 'admin.project_role_assignment.%')=3,'audit of scoped mutations');

\ir admin-project-role-assignments-rollback.sql
SELECT public.assert_case(to_regprocedure('public.p6_admin_project_role_assignments(uuid,uuid)') IS NULL
 AND (SELECT signature FROM preexisting_role_decision)=md5(pg_get_functiondef(
    'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure))
 AND (SELECT count(*) FROM p6one_admin_project_roles.assignments)=2
 AND (SELECT count(*) FROM public.canonical_audit_events WHERE action_key LIKE 'admin.project_role_assignment.%')=3,
 'rollback restores resolver and preserves assignments and audit');
\echo ADMIN_PROJECT_ROLE_ASSIGNMENTS_ISOLATED_PASS
