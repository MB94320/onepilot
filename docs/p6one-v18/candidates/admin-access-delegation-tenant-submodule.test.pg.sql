\ir admin-access-delegation-tenant-submodule.sql

SET ROLE authenticated;
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SET fixture.aal='aal2';
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
SELECT NOT public.p6one_authorize(:'org','pilotage','READ') AS no_parent_read \gset
SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_case(jsonb_array_length(public.p6_admin_access_delegation_options_for_object(:'org',:'director',
 'pilotage.access_sharing',:'org')->'options')=0,'tenant admin without independent exact authority cannot offer the tuple');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''20 minutes'')',
 :'org','create',:'director','No independent Pilotage sharing authority','pilotage','READ','pilotage.access_sharing',:'org'),'42501');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'director',
 'pilotage.access_sharing',:'org')->'options'
 @> '[{"module_key":"pilotage","permission_key":"READ","scope_key":"pilotage.access_sharing"}]'::jsonb,
 'tenant-submodule offer supports an internal manager');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'director','pilotage.access_sharing',:'outside'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'director','Unsupported Pilotage action','pilotage','WRITE','pilotage.access_sharing',:'org'),'22023');
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Assign personal sharing register',
 'pilotage','READ','pilotage.access_sharing',:'org',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS internal_sharing \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Assign exact governance approval again',
 'projects','APPROVE','projects.governance',:'dossier_project',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS current_approval \gset
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(public.p6_pilotage_access_registry_self_service(:'org')#>>'{rules,0,id}'=:'internal_sharing'
 AND jsonb_array_length(public.p6_pilotage_access_registry_self_service(:'org')->'rules')=1
 AND (public.p6_project_record_detail(:'org',:'dossier_project')->>'canApprove')::boolean
 AND NOT (public.p6_project_record_detail(:'org',:'dossier_project')->>'canWrite')::boolean
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','project',:'other_dossier_project')
 AND (NOT public.p6one_authorize(:'org','pilotage','READ'))=:'no_parent_read'::boolean
 AND NOT public.p6one_authorize(:'org','pilotage','SHARE'),
 'same manager composes personal Pilotage and exact project approval independently');
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'outside'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
SET fixture.aal='aal2';
RESET ROLE;

INSERT INTO p6one_admin_invite_claim.membership_module_ceilings VALUES (:'org',:'director',ARRAY['projects']);
SET ROLE authenticated;
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'dossier_project')->>'canApprove')::boolean,
 'invitation ceiling excludes Pilotage without removing the allowed Projects scope');
RESET ROLE;
DELETE FROM p6one_admin_invite_claim.membership_module_ceilings WHERE organization_id=:'org' AND user_id=:'director';
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','pilotage','READ','pilotage.access_sharing',:'org','deny',statement_timestamp())
 RETURNING id AS fixture_deny \gset
SET ROLE authenticated;
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'internal_sharing',
 'Revoke scoped manager consultation')->>'revoked_at' IS NOT NULL,'canonical targeted revocation');
SELECT public.p6_admin_access_delegation(:'org','revoke',:'current_approval','Revoke scoped manager approval');
RESET ROLE;
DELETE FROM public.canonical_access_grants WHERE organization_id=:'org' AND id=:'fixture_deny';
SET ROLE authenticated;
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
RESET ROLE;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
\ir admin-access-delegation-tenant-submodule-rollback.sql
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'internal_sharing' AND revoked_at IS NOT NULL)
 AND NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_access_delegation.tenant_submodule_contracts()')),
 'rollback preserves receipts and removes the additional contract helpers');
\echo ADMIN_ACCESS_DELEGATION_TENANT_SUBMODULE_ISOLATED_PASS
