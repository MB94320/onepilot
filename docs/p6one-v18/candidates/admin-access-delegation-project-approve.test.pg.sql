-- Run while the WBS policies are active on a network-isolated database.
RESET ROLE;
CREATE TABLE public.canonical_role_registry(role_key text PRIMARY KEY,platform_role boolean NOT NULL);
INSERT INTO public.canonical_role_registry VALUES ('member',false),('manager',false),('external',false),('platform_founder',true);
INSERT INTO public.canonical_role_permissions VALUES
 ('manager','projects','READ'),('manager','projects','APPROVE'),('manager','finance','READ'),
 ('tenant_owner','projects','READ'),('tenant_owner','projects','SHARE'),('tenant_owner','projects','APPROVE'),
 ('tenant_owner','admin','ADMIN');
ALTER TABLE public.platform_subscriptions ADD COLUMN starts_at timestamptz NOT NULL DEFAULT '2000-01-01',ADD COLUMN ends_at timestamptz;
INSERT INTO public.platform_plan_versions(id,version) VALUES ('40000000-0000-4000-8000-000000000001',3);
\ir admin-additional-project-role-assignments.sql
\ir founder-v52-internal-feature-catalog.sql
\ir admin-licence-subscription-window.sql
\ir admin-access-delegation-object-options.sql
\ir admin-access-delegation-project-approve.sql

\set approver '20000000-0000-4000-8000-000000000089'
\set approver_session '30000000-0000-4000-8000-000000000089'
INSERT INTO auth.users(id) VALUES (:'approver');
INSERT INTO auth.sessions VALUES (:'approver_session',:'approver','aal2',NULL);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 VALUES (:'org',:'approver','manager','active',statement_timestamp()-interval '1 day');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'approver','projects','READ','project',:'planning','allow',statement_timestamp()-interval '1 day');

INSERT INTO auth.sessions VALUES ('30000000-0000-4000-8000-000000000004',:'owner','aal2',NULL);
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 SELECT :'org',:'owner','projects',key,'project',:'other_planning','allow',
  statement_timestamp()-interval '1 day',statement_timestamp()+interval '1 hour' FROM unnest(ARRAY['READ','SHARE','APPROVE']) permission(key);
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000004';
SET fixture.session = '30000000-0000-4000-8000-000000000004';
SET fixture.aal='aal2';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'approver','Approval cannot outlive independent authority','projects','APPROVE','project',:'other_planning'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'approver','Project owner grants a shorter term','projects','APPROVE',
 'project',:'other_planning',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS temporary_approval \gset
SELECT public.assert_throws(format(
 'SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,p_ends_at=>now()+interval ''2 hours'')',
 :'org','extend',:'temporary_approval','Extension exceeds independent authority'),'42501');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'temporary_approval','Revoke owner test grant')->>'revoked_at' IS NOT NULL,
 'independent authority allows a strictly bounded grant and targeted revocation');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_case(
 (public.p6_admin_access_delegation_options_for_object(:'org',:'approver','project',:'planning')->'options')
  @>jsonb_build_array(jsonb_build_object('module_key','projects','permission_key','APPROVE','scope_key','project')),
 'the project-specific catalogue advertises the exact approved tuple');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'member','Member cannot approve','projects','APPROVE','project',:'planning'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'approver','Other tenant object denied','projects','APPROVE','project',:'cross_project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'approver','Finance approval undisclosed','finance','APPROVE','project',:'planning'),'22023');
SELECT public.p6_admin_access_delegation(:'org','create',:'approver','Project approval test','projects','APPROVE','project',
 :'planning',p_ends_at=>statement_timestamp()+interval '1 day')->>'id' AS approval \gset
SELECT public.assert_case(public.p6_admin_access_delegation_read(:'org',:'approval')->>'permission_key'='APPROVE',
 'the existing readback returns the exact canonical grant');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','extend',:'approval','Extend approval test',
 p_ends_at=>statement_timestamp()+interval '2 days')->>'permission_key'='APPROVE','existing extend works');
SET fixture.uid = :'approver';
SET fixture.session = :'approver_session';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','APPROVE','project',:'planning')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'other_planning')
 AND NOT public.p6one_authorize(:'outside','projects','APPROVE','project',:'planning')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'planning')
 AND NOT public.p6one_authorize(:'org','finance','APPROVE','project',:'planning'),
 'the recipient can approve only the authorized project within its tenant');
SET fixture.aal='aal1';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'planning'),'effective approval requires AAL2');
SET fixture.aal='aal2';

RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,effect,starts_at)
 VALUES (:'org',:'approver','projects','APPROVE','tenant','deny',statement_timestamp());
SET ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'planning'),'explicit tenant deny suppresses managed approval');
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE organization_id=:'org' AND user_id=:'approver' AND effect='deny';
UPDATE public.organization_members SET created_at=created_at+interval '1 second' WHERE organization_id=:'org' AND user_id=:'approver';
SET ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'planning'),'replacement membership does not inherit approval');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'approval','Revoke approval test')->>'revoked_at' IS NOT NULL,
 'the existing revoke can remove a grant after replacement of the membership');
RESET ROLE;
\ir admin-access-delegation-project-approve-rollback.sql
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'approval')=3
 AND EXISTS (SELECT FROM public.canonical_access_grants WHERE id=:'approval' AND revoked_at IS NOT NULL)
 AND to_regprocedure('p6one_admin_access_delegation.effective_approval(uuid,uuid,uuid,uuid)') IS NULL,
 'rollback retains the canonical grant and its audit history');
\ir admin-access-delegation-object-options-rollback.sql
\ir admin-licence-subscription-window-rollback.sql
\ir admin-additional-project-role-assignments-rollback.sql
\echo ADMIN_ACCESS_DELEGATION_PROJECT_APPROVE_ISOLATED_PASS
