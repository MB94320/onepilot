-- Reuse the linked governance fixture and its authenticated exact project read.
RESET ROLE;
\ir admin-project-director-governance.sql
UPDATE public.project_projects SET project_manager_employee_id=:'person' WHERE organization_id=:'org' AND id=:'metadata_project';
SET ROLE authenticated;
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_project_role_profiles(:'org',:'director')->'catalog'->'profiles'
 @> '[{"role_key":"project_director","permissions":[],"governance_option":{"role_key":"project_director","module_key":"projects","permission_key":"APPROVE","scope_key":"projects.governance"}}]',
 'Director approval must be an explicit, exact option');
SELECT public.p6_project_record_command(:'org','CREATE_PROJECT_RECORD',gen_random_uuid(),:'metadata_project',
 jsonb_build_object('kind','KOM','content',jsonb_build_object('title','Independent approval fixture','date','2026-12-04',
 'objectives','Verify the scoped role','decisions','Proceed with synthetic QA','participants',jsonb_build_array(:'person'))),
 'Create a synthetic dossier using the independent editor')->>'id' AS director_record \gset
SELECT public.p6_admin_project_role_assignment(:'org','create',:'director','Qualified director exact approval',
 :'metadata_project','project_director',NULL,statement_timestamp()+interval '15 minutes',true) AS director_receipt \gset
SELECT :'director_receipt'::jsonb->>'id' AS director_role, :'director_receipt'::jsonb#>>'{governance_delegation,id}' AS director_grant \gset
SELECT public.assert_case(:'director_receipt'::jsonb#>>'{governance_delegation,permission_key}'='APPROVE'
 AND (:'director_receipt'::jsonb#>>'{governance_delegation,can_extend_linked}')::boolean, 'readback preserves the exact action and linked lifecycle');
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'metadata_project')->>'canApprove')::boolean
 AND NOT (public.p6_project_record_detail(:'org',:'metadata_project')->>'canWrite')::boolean
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','projects.governance',:'composed_project')
 AND NOT public.p6one_authorize(:'outside','projects','APPROVE','projects.governance',:'metadata_project'),
 'APPROVE does not widen to WRITE, another project or another tenant');
SELECT public.p6_project_record_command(:'org','VALIDATE_PROJECT_RECORD',gen_random_uuid(),:'director_record',
 '{"revision":1}'::jsonb,'Independently approve the bounded synthetic dossier')->>'id';
SELECT public.assert_case(public.p6_project_record_detail(:'org',:'metadata_project')->'versions'->0->>'status'='VALIDATED',
 'approval under the linked role persists on the exact dossier');
SET fixture.aal='aal1';
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'metadata_project')->>'canApprove')::boolean,'AAL1 cannot use the linked approval');
SET fixture.aal='aal2';
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','extend',:'director_role','Extend linked project approval',
 NULL,NULL,NULL,statement_timestamp()+interval '20 minutes',true) AS extended_director \gset
SELECT public.assert_case(:'extended_director'::jsonb#>>'{governance_delegation,id}'=:'director_grant'
 AND :'extended_director'::jsonb->>'ends_at'=:'extended_director'::jsonb#>>'{governance_delegation,ends_at}',
 'the same grant and role are extended to the same expiry');
SELECT public.p6_admin_project_role_assignment(:'org','suspend',:'director_role','Suspend the linked approval')->>'status';
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'metadata_project')->>'canApprove')::boolean,'suspension closes the linked approval');
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','reactivate',:'director_role','Reactivate within the checked authority')->>'status';
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case((public.p6_project_record_detail(:'org',:'metadata_project')->>'canApprove')::boolean,'reactivation restores the checked approval');
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','revoke',:'director_role','Remove only the linked approval from the fixture')->>'status';
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'metadata_project')->>'canApprove')::boolean,'approval is removed on role revocation');
RESET ROLE;
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'director_grant' AND revoked_at IS NOT NULL),
 'linked grant provenance survives revocation');
\ir admin-project-director-governance-rollback.sql
\echo ADMIN_PROJECT_DIRECTOR_GOVERNANCE_PASS
