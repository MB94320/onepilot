-- Include while both WBS candidates are active in the network-isolated fixture.
RESET ROLE;
ALTER TABLE public.organization_members ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT statement_timestamp();
INSERT INTO public.canonical_role_permissions VALUES ('external','projects','READ');
\set external '20000000-0000-4000-8000-000000000086'
INSERT INTO auth.users(id) VALUES (:'external');
INSERT INTO auth.sessions VALUES ('30000000-0000-4000-8000-000000000086',:'external','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'external','external','active',statement_timestamp()-interval '1 day');
\ir admin-planning-external-read.sql
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'external','External generic project blocked','projects','READ','project',:'planning'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'external','External planning write blocked','projects','WRITE','projects.planning',:'planning'),'22023');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','External exact planning read','projects','READ','projects.planning',
 :'planning',p_ends_at=>statement_timestamp()+interval '1 day')->>'id' AS external_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'external')->'grant_ids'=jsonb_build_array(:'external_grant'::uuid)
 AND public.p6_admin_access_delegation_read(:'org',:'external_grant')->>'scope_key'='projects.planning',
 'existing management and readback use the same canonical external grant');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','extend',:'external_grant','External bounded extension',
 p_ends_at=>statement_timestamp()+interval '2 days')->>'scope_key'='projects.planning',
 'external WBS grant can be extended in the same membership');

SET fixture.uid = '20000000-0000-4000-8000-000000000086';
SET fixture.session = '30000000-0000-4000-8000-000000000086';
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NOT NULL
 AND public.p6_planning_read_context(:'org',:'other_planning') IS NULL
 AND public.p6_planning_read_context(:'outside',:'planning') IS NULL
 AND (SELECT array_agg(project_id) FROM public.project_tasks)=ARRAY[:'planning'::uuid]
 AND NOT EXISTS(SELECT FROM public.project_projects)
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'planning')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'planning'),
 'external sees exact WBS task via RLS, without project master, other tenant, write or approval');
SET fixture.aal='aal1';
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NULL
 AND NOT EXISTS(SELECT FROM public.project_tasks),'external read requires AAL2');
SET fixture.aal='aal2';

RESET ROLE;
UPDATE public.organization_members SET created_at=created_at+interval '1 second'
 WHERE organization_id=:'org' AND user_id=:'external';
SET ROLE authenticated;
SELECT public.assert_case(public.p6_planning_read_context(:'org',:'planning') IS NULL
 AND NOT EXISTS(SELECT FROM public.project_tasks),'replacement membership does not inherit external read');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>now()+interval ''3 days'')',
 :'org','extend',:'external_grant','External new membership extension refused'),'42501');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'external_grant','Revoke external grant safely')->>'revoked_at' IS NOT NULL,
 'admin can revoke after replacement');

RESET ROLE;
\ir admin-planning-external-read-rollback.sql
SET ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'external','External create after rollback','projects','READ','projects.planning',:'planning'),'42501');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'external_grant')=3
 AND EXISTS (SELECT FROM public.canonical_access_grants WHERE id=:'external_grant' AND revoked_at IS NOT NULL)
 AND to_regprocedure('p6one_admin_access_delegation.external_planning_source(uuid,uuid,uuid)') IS NULL,
 'reverse deployment preserves grant and audit history');
\echo ADMIN_EXTERNAL_WBS_READ_ISOLATED_PASS
