-- Run inside the published-order fixture with the live pause candidate applied.
RESET ROLE;
SELECT current_setting('fixture.uid') AS prior_profile_uid,current_setting('fixture.session') AS prior_profile_session,
 current_setting('fixture.aal') AS prior_profile_aal \gset
\ir admin-access-delegation-pause.sql
ALTER TABLE public.canonical_role_registry
 ADD COLUMN fr_label text NOT NULL DEFAULT 'Fixture',
 ADD COLUMN rank integer NOT NULL DEFAULT 0,
 ADD CONSTRAINT canonical_role_registry_role_key_check CHECK (role_key IN (
  'platform_founder','tenant_owner','tenant_admin','manager','member','external'));
\ir admin-project-responsibility-profiles.sql
\ir admin-project-role-governance-authority.sql

\set composed_project '50000000-0000-4000-8000-000000000593'
\set metadata_project '50000000-0000-4000-8000-000000000594'
INSERT INTO public.project_projects(id,organization_id,code,status)
 VALUES (:'composed_project',:'org','PRJ-FIXTURE-COMPOSED','active'),
 (:'metadata_project',:'org','PRJ-FIXTURE-METADATA','active');
INSERT INTO public.canonical_role_permissions VALUES ('manager','projects','WRITE') ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 SELECT :'org',:'director','projects','READ','project',id,'allow',
  statement_timestamp()-interval '1 day',statement_timestamp()+interval '30 minutes'
 FROM public.project_projects WHERE id IN (:'composed_project',:'metadata_project');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 SELECT :'org',:'admin','projects',key,'project',:'composed_project','allow',
  statement_timestamp()-interval '1 day',statement_timestamp()+interval '30 minutes'
 FROM unnest(ARRAY['READ','SHARE']) AS permission(key);

SELECT public.assert_case(
 NOT has_table_privilege('authenticated','p6one_admin_project_roles.governance_grants','INSERT,DELETE,TRUNCATE')
 AND NOT has_function_privilege('anon','public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)','EXECUTE')
 AND has_function_privilege('authenticated','public.p6_admin_project_role_assignment(uuid,text,uuid,text,uuid,text,timestamptz,timestamptz,boolean)','EXECUTE'),
 'role composition retains private writes and only authenticated RPC access');

SET ROLE authenticated;
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_project_role_profiles(:'org',:'director')->'catalog'->'profiles'
 @> '[{"role_key":"project_manager","permissions":[],"governance_option":{"role_key":"project_manager","module_key":"projects","permission_key":"WRITE","scope_key":"projects.governance"}}]',
 'catalogue advertises the exact reviewable opt-in tuple');
SELECT public.p6_admin_project_role_assignment(:'org','create',:'director','Keep historical responsibility alone',
 :'metadata_project','project_manager',NULL,statement_timestamp()+interval '20 minutes')->>'id' AS metadata_role \gset
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L,NULL,statement_timestamp()+interval ''45 minutes'',true)',
 :'org','create',:'director','Do not outlive recipient project READ',:'composed_project','project_manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L,NULL,statement_timestamp()+interval ''20 minutes'',true)',
 :'org','create',:'director','Reject a project belonging to another tenant',:'cross_project','project_manager'),'42501');
SELECT public.p6_admin_project_role_assignment(:'org','create',:'director','Grant the exact Project Manager governance option',
 :'composed_project','project_manager',NULL,statement_timestamp()+interval '20 minutes',true) AS created \gset
SELECT :'created'::jsonb->>'id' AS role_id,:'created'::jsonb#>>'{governance_delegation,id}' AS linked_grant \gset

SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','WRITE','projects.governance',:'metadata_project')
 AND public.p6one_authorize(:'org','projects','WRITE','projects.governance',:'composed_project')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'composed_project')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','projects.governance',:'composed_project')
 AND NOT public.p6one_authorize(:'org','projects','DELETE','project',:'composed_project')
 AND NOT public.p6one_authorize(:'outside','projects','WRITE','projects.governance',:'composed_project'),
 'only the new manager opt-in supplies exact governance editing, without deletion or approval');
SELECT public.p6_project_record_command(:'org','CREATE_PROJECT_RECORD',gen_random_uuid(),:'composed_project',
 '{"kind":"RETEX","content":{}}','Write through the composed profile')->>'id' AS composed_record \gset
SELECT public.assert_throws(format('SELECT public.p6_project_record_command(%L,%L,gen_random_uuid(),%L,%L,%L)',
 :'org','VALIDATE_PROJECT_RECORD',:'composed_record','{"revision":1}','Chef cannot approve their record'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'composed_project')->>'canWrite')::boolean,
 'a downgraded session never inherits the scoped governance grant');
SET fixture.aal='aal2';

BEGIN;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','projects','WRITE','tenant',:'org','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','WRITE','projects.governance',:'composed_project'),
 'a fresh canonical tenant deny also defeats a previously linked role in the canonical resolver');
ROLLBACK;

SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','suspend',:'role_id','Suspend the linked manager role')->>'status';
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','WRITE','projects.governance',:'composed_project'),
 'suspension closes both authorities');
SET fixture.uid = :'admin';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','project',:'composed_project')
 AND public.p6one_authorize(:'org','projects','SHARE','project',:'composed_project')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'composed_project'),
 'the ordinary administrator has independent READ/SHARE but lacks WRITE');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L)',
 :'org','reactivate',:'role_id','READ and SHARE cannot restore linked WRITE'),'42501');
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','reactivate',:'role_id','Restore the checked and bounded manager role')->>'status';
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'composed_project')->>'canWrite')::boolean,
 'supported route can write again after reactivation');
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','revoke',:'role_id','Revoke the manager role and its specific linked grant')->>'status';
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','WRITE','projects.governance',:'composed_project'),
 'role revocation denies the linked action');
RESET ROLE;
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'linked_grant' AND revoked_at IS NOT NULL)
 AND EXISTS(SELECT FROM public.canonical_audit_events WHERE target_id=:'role_id' AND action_key='admin.project_role_assignment.link_governance')
 AND (SELECT role FROM public.organization_members WHERE organization_id=:'org' AND user_id=:'director')='manager',
 'targeted linked grant revoked, provenance retained and primary role preserved');

\ir admin-project-role-governance-authority-rollback.sql
SELECT public.assert_throws(format(
 'INSERT INTO p6one_admin_project_roles.governance_grants(assignment_id,grant_id,organization_id) VALUES (%L,%L,%L)',
 :'role_id',:'linked_grant',:'org'),'23514');
\ir admin-project-role-governance-authority.sql
SELECT public.assert_case(EXISTS(SELECT FROM p6one_admin_project_roles.governance_grants
 WHERE assignment_id=:'role_id' AND grant_id=:'linked_grant' AND organization_id=:'org')
 AND NOT EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'linked_grant' AND revoked_at IS NULL),
 'reinstallation verifies private history and does not restore access');
\ir admin-project-role-governance-authority-rollback.sql
\ir admin-project-responsibility-profiles-rollback.sql
\ir admin-access-delegation-pause-rollback.sql
SET fixture.uid = :'prior_profile_uid';
SET fixture.session = :'prior_profile_session';
SET fixture.aal = :'prior_profile_aal';
\echo ADMIN_PROJECT_ROLE_GOVERNANCE_AUTHORITY_PASS
