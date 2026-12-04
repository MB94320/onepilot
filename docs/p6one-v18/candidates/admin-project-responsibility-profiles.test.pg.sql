\set ON_ERROR_STOP on
\ir additional-project-roles-before-rollback.fixture.sql

ALTER TABLE public.canonical_role_registry
 ADD COLUMN fr_label text NOT NULL DEFAULT 'Fixture',
 ADD COLUMN rank integer NOT NULL DEFAULT 0,
 ADD CONSTRAINT canonical_role_registry_role_key_check CHECK (role_key IN (
  'platform_founder','tenant_owner','tenant_admin','manager','member','external'));
UPDATE public.organization_members SET role='manager' WHERE organization_id=:'org' AND user_id=:'recipient';
CREATE TEMP TABLE decision_before_responsibilities AS SELECT md5(pg_get_functiondef(
 'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)) AS digest;
\ir admin-project-responsibility-profiles.sql

SELECT public.assert_case(
 NOT has_function_privilege('anon','public.p6_admin_project_role_profiles(uuid,uuid)','EXECUTE') AND
 NOT has_function_privilege('service_role','public.p6_admin_project_role_profiles(uuid,uuid)','EXECUTE') AND
 has_function_privilege('authenticated','public.p6_admin_project_role_profiles(uuid,uuid)','EXECUTE') AND
 NOT has_table_privilege('authenticated','p6one_admin_project_roles.assignments','SELECT') AND
 (SELECT relrowsecurity FROM pg_class WHERE oid='p6one_admin_project_roles.assignments'::regclass),'new reader ACL and existing RLS');
SELECT public.assert_case(
 NOT EXISTS(SELECT FROM public.canonical_role_permissions WHERE role_key IN ('project_director','project_manager')) AND
 (SELECT digest FROM decision_before_responsibilities)=md5(pg_get_functiondef(
 'public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)),'no implicit grant or resolver change');

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SET fixture.aal='aal2';
SELECT public.p6one_authorization_decision(:'org','projects','WRITE','project',:'role_project') AS prior_write,
 public.p6one_authorization_decision(:'org','projects','APPROVE','project',:'role_project') AS prior_approve,
 public.p6one_authorization_decision(:'org','projects','READ','project',:'role_project') AS prior_read \gset
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_profiles(%L,%L)',:'org',:'recipient'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Administrator has no project authority',:'role_project','project_director'),'42501');

SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_profiles(%L,%L)',:'org',:'recipient'),'42501');
SET fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_project_role_profiles(:'org',:'recipient')->'catalog'->'profiles'
 @> '[{"role_key":"project_director","permissions":[]},{"role_key":"project_manager","permissions":[]}]'::jsonb,
 'catalogue distinguishes the two responsibilities without rights');
SELECT public.assert_case(jsonb_array_length(public.p6_admin_project_role_assignment_catalog(:'org')->'profiles')=2,'legacy catalogue preserved');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'owner','Protected owner cannot be assigned',:'role_project','project_director'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_project_role_assignment(%L,%L,%L,%L,%L,%L)',
 :'org','create',:'recipient','Adjacent organization project',:'cross_project','project_manager'),'42501');

SELECT public.p6_admin_project_role_assignment(:'org','create',:'recipient','Assign director responsibility',:'role_project',
 'project_director',NULL,statement_timestamp()+interval '20 minutes')->>'id' AS director \gset
SELECT public.p6_admin_project_role_assignment(:'org','create',:'recipient','Assign manager responsibility',:'role_project',
 'project_manager')->>'id' AS manager \gset
SELECT public.assert_case(public.p6_admin_project_role_profiles(:'org',:'recipient')->'assignments'->'rows'
 @> jsonb_build_array(jsonb_build_object('id',:'director','permissions','[]'::jsonb),jsonb_build_object('id',:'manager','permissions','[]'::jsonb)),
 'both assignments persisted with exact receipts and no rights');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','suspend',:'director','Suspend director responsibility')->>'status'='suspended',
 'suspend responsibility');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','reactivate',:'director','Reactivate director responsibility')->>'status'='active',
 'reactivate responsibility');
SELECT public.assert_case(public.p6_admin_project_role_assignment(:'org','revoke',:'director','End director responsibility')->>'status'='revoked',
 'revoke only requested responsibility');

SET fixture.uid = '20000000-0000-4000-8000-000000000057';
SET fixture.session = '30000000-0000-4000-8000-000000000057';
SELECT public.assert_case(
 public.p6one_authorization_decision(:'org','projects','WRITE','project',:'role_project')=:'prior_write'::jsonb AND
 public.p6one_authorization_decision(:'org','projects','APPROVE','project',:'role_project')=:'prior_approve'::jsonb AND
 public.p6one_authorization_decision(:'org','projects','READ','project',:'role_project')=:'prior_read'::jsonb,
 'active responsibility leaves real canonical authorization decisions unchanged');
RESET ROLE;
SELECT public.assert_case((SELECT role FROM public.organization_members WHERE organization_id=:'org' AND user_id=:'recipient')='manager',
 'primary membership role unchanged');

\ir admin-project-responsibility-profiles-rollback.sql
SELECT public.assert_case(to_regprocedure('public.p6_admin_project_role_profiles(uuid,uuid)') IS NULL AND
 (SELECT count(*) FROM p6one_admin_project_roles.assignments WHERE id IN (:'director',:'manager'))=2 AND
 (SELECT count(*) FROM public.canonical_audit_events WHERE target_id IN (:'director',:'manager'))=5,
 'rollback disables the new interface and retains both assignments and audit history');
\ir admin-project-responsibility-profiles.sql
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_project_role_profiles(:'org',:'recipient')->'assignments'->'rows'
 @> jsonb_build_array(jsonb_build_object('id',:'director','status','revoked'),jsonb_build_object('id',:'manager','status','active')),
 'reactivation restores lifecycle visibility and retains previous status');
RESET ROLE;
\echo ADMIN_PROJECT_RESPONSIBILITY_PROFILES_ISOLATED_PASS
