\set ON_ERROR_STOP on
\ir admin-access-delegation.test.pg.sql
\ir admin-canonical-audit-truncate-acl.sql
\ir admin-access-delegation.sql

-- The extra DEMO membership field verified in the canonical schema is created_at.
ALTER TABLE public.organization_members ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp();
CREATE TABLE public.canonical_role_registry(role_key text PRIMARY KEY,platform_role boolean NOT NULL);
INSERT INTO public.canonical_role_registry VALUES ('member',false),('manager',false),('external',false),('platform_founder',true);
INSERT INTO public.canonical_role_permissions VALUES
 ('manager','projects','READ'),('manager','finance','READ'),('manager','projects','WRITE'),('manager','projects','APPROVE'),
 ('external','projects','READ');
\set recipient '20000000-0000-4000-8000-000000000057'
\set role_project '50000000-0000-4000-8000-000000000057'
\set scheduled_project '50000000-0000-4000-8000-000000000058'
INSERT INTO auth.users(id) VALUES (:'recipient');
INSERT INTO auth.sessions VALUES ('30000000-0000-4000-8000-000000000057',:'recipient','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'recipient','external','active',statement_timestamp()-interval '1 day');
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
\ir admin-additional-project-role-assignments.sql

SELECT public.assert_case(
 NOT has_function_privilege('anon','public.p6_admin_project_role_assignments(uuid,uuid)','EXECUTE') AND
 NOT has_function_privilege('service_role','public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz)','EXECUTE') AND
 NOT has_table_privilege('authenticated','p6one_admin_project_roles.assignments','SELECT') AND
 NOT has_table_privilege('authenticated','p6one_admin_project_roles.assignments','INSERT') AND
 (SELECT relrowsecurity FROM pg_class WHERE oid='p6one_admin_project_roles.assignments'::regclass),'assignment ACL and RLS');

SET ROLE authenticated;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SET fixture.aal='aal2';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible) AND
 public.p6one_authorization_decision(:'org','finance','READ','project',:'role_project')->>'code'='ROLE_DENIED','no baseline role READ Finance');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignments(%L,%L)',:'org',:'recipient'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Fixture admin cannot delegate this scope',:'role_project','manager'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Fixture denied AAL',:'role_project','manager'),'42501');
SET fixture.aal='aal2';
SELECT public.assert_case(jsonb_array_length(public.p6_admin_project_role_assignment_catalog(:'org')->'profiles')=2,'two canonical profiles');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'owner','Fixture protected owner',:'role_project','manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'founder','Fixture self assignment',:'role_project','manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Fixture other tenant object',:'cross_project','manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Fixture elevated profile',:'role_project','platform_founder'),'22023');

SELECT public.p6_admin_project_role_assignment(:'org','create',:'recipient','Fixture permanent project role',
 :'role_project','manager')->>'id' AS manager_assignment \gset
SELECT public.p6_admin_project_role_assignment(:'org','create',:'recipient','Fixture second project role',
 :'role_project','member',NULL,statement_timestamp()+interval '2 days')->>'id' AS member_assignment \gset
SELECT public.assert_case(jsonb_array_length(public.p6_admin_project_role_assignments(:'org',:'recipient')->'rows')=2
 AND public.p6_admin_project_role_assignments(:'org',:'recipient')->'rows'->0->>'id'=:'member_assignment',
 'list persists two distinct cumulative profiles');
SELECT public.assert_case(public.p6_admin_project_role_assignments(:'org',:'recipient')->'rows'->0->>'status'='active'
 AND jsonb_array_length(public.p6_admin_project_role_assignments(:'org',:'recipient')->'rows'->0->'permissions')=2,'two permissions only');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Fixture duplicate role',:'role_project','manager'),'22023');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','create',:'recipient','Fixture scheduled role',
 :'scheduled_project','manager',statement_timestamp()+interval '1 day',statement_timestamp()+interval '2 days')->>'status'='scheduled',
 'scheduled role');
SELECT public.assert_case((public.p6_admin_project_role_assignment(:'org','extend',:'member_assignment','Fixture extension',
 p_ends_at=>statement_timestamp()+interval '4 days')->>'ends_at')::timestamptz>statement_timestamp()+interval '3 days','extension persists');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','suspend',:'manager_assignment','Fixture suspend') ->>'status'='suspended',
 'suspend persists');

SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SELECT public.assert_case(public.current_organization_role(:'org')='external'
 AND public.p6one_authorization_decision(:'org','finance','READ','project',:'role_project')->>'source'='additional_project_role'
 AND NOT public.p6one_authorize(:'org','finance','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'role_project')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'role_project')
 AND NOT public.p6one_authorize(:'org','admin','ADMIN','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','finance','READ','project',:'cross_project'),'scoped role real without principal elevation');
SELECT public.assert_case((SELECT array_agg(id) FROM public.fixture_project_visible)=ARRAY[51]
 AND (SELECT array_agg(id) FROM public.fixture_finance_event WHERE id IN (51,52))=ARRAY[51],'two RLS consumers, second role survives first suspension');
SET fixture.aal='aal1';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'recipient requires AAL2');
SET fixture.aal='aal2';
RESET ROLE;

INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'recipient','finance','READ','project',:'role_project','deny',statement_timestamp());
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_finance_event WHERE id=51)
 AND EXISTS(SELECT FROM public.fixture_project_visible WHERE id=51),'exact deny wins with principal Finance READ absent');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L)',
 :'org','reactivate',:'manager_assignment','Fixture reactivation veto'),'42501');
RESET ROLE;
UPDATE public.canonical_access_grants SET scope_key='tenant',scope_id=NULL WHERE organization_id=:'org'
 AND user_id=:'recipient' AND module_key='finance' AND effect='deny';
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_finance_event WHERE id=51)
 AND EXISTS(SELECT FROM public.fixture_project_visible WHERE id=51),'tenant deny also wins');
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE organization_id=:'org'
 AND user_id=:'recipient' AND module_key='finance' AND effect='deny';

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','reactivate',:'manager_assignment','Fixture restored') ->>'status'='active',
 'valid reactivation');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','revoke',:'member_assignment','Fixture revoke second role') ->>'status'='revoked',
 'scoped revoke persists');
SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SELECT public.assert_case(EXISTS(SELECT FROM public.fixture_project_visible WHERE id=51),'remaining profile still works after other revocation');
RESET ROLE;

UPDATE public.organization_members SET suspended_at=statement_timestamp() WHERE organization_id=:'org' AND user_id=:'recipient';
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'membership suspension closes assignment authority');
RESET ROLE;
UPDATE public.organization_members SET suspended_at=NULL,created_at=created_at+interval '1 second'
 WHERE organization_id=:'org' AND user_id=:'recipient';
SET ROLE authenticated;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'replacement membership cannot inherit old role');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','revoke',:'manager_assignment','Fixture revoke older assignment')->>'status'='revoked',
 'revocation remains possible for the old grant');
RESET ROLE;
UPDATE public.organization_members SET created_at=created_at-interval '1 second' WHERE organization_id=:'org' AND user_id=:'recipient';
UPDATE p6one_admin_project_roles.assignments SET starts_at=statement_timestamp()-interval '2 days',
 ends_at=statement_timestamp()-interval '1 day' WHERE project_id=:'scheduled_project';
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.fixture_project_visible),'expiry and revocations close RLS on original membership');
RESET ROLE;

\ir admin-additional-project-role-assignments-rollback.sql
SELECT public.assert_case(to_regprocedure('public.p6_admin_project_role_assignments(uuid,uuid)') IS NULL
 AND (SELECT signature FROM preexisting_role_decision)=md5(pg_get_functiondef(
    'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure))
 AND (SELECT count(*) FROM p6one_admin_project_roles.assignments)=3
 AND (SELECT count(*) FROM public.canonical_audit_events WHERE action_key LIKE 'admin.project_role_assignment.%')=8,
 'rollback restores resolver and preserves assignments and audit');
\echo ADMIN_ADDITIONAL_PROJECT_ROLES_ISOLATED_PASS
