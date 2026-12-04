-- Exact isolated copy of the running delegation and capacity definitions.
RESET ROLE;
CREATE SCHEMA p6one_project_capacity_private;
\ir project-staffing-capacity-before.fixture.sql
ALTER TABLE public.hr_employees ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.project_staffing_assignments ADD COLUMN staffing_need_id uuid,
 ADD COLUMN planned_hours numeric,ADD COLUMN start_date date,ADD COLUMN end_date date;
CREATE TABLE public.project_staffing_needs(id uuid PRIMARY KEY,organization_id uuid,project_id uuid,
 requested_hours numeric,start_date date,end_date date,staffing_status text);
\set staffing_project '0678dde3-ffd2-4134-b06c-e4d64391151d'
INSERT INTO public.project_projects(id,organization_id,code,status)
 VALUES (:'staffing_project',:'org','PRJ-FIXTURE-STAFFING','active');
INSERT INTO public.project_staffing_needs
 VALUES ('50000000-0000-4000-8000-000000000250',:'org',:'staffing_project',12,'2027-03-01','2027-03-05','open');
INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,assignment_status,staffing_need_id,planned_hours,start_date,end_date)
 VALUES ('50000000-0000-4000-8000-000000000251',:'org',:'staffing_project',:'person','planned','50000000-0000-4000-8000-000000000250',7,'2027-03-01','2027-03-05'),
 ('50000000-0000-4000-8000-000000000252',:'org',:'other_dossier_project',:'person','planned',NULL,27,'2027-03-01','2027-03-05');
INSERT INTO public.canonical_module_registry VALUES ('resources',true,'Ressources',50) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_plan_entitlements VALUES ('40000000-0000-4000-8000-000000000001','module.resources',true) ON CONFLICT DO NOTHING;
DELETE FROM public.canonical_role_permissions WHERE role_key='manager' AND module_key='resources' AND permission_key='READ';
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES (:'org',:'director','projects','READ','project',:'staffing_project','allow',statement_timestamp()-interval '10 minutes',statement_timestamp()+interval '30 minutes');
\ir admin-access-delegation-project-staffing.sql

SET ROLE authenticated;
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SET fixture.aal='aal2';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','resources','READ'),'manager does not have the parent Resources permission');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'director','resources.staffing',:'staffing_project')->'options'
 @> '[{"scope_key":"resources.staffing","module_key":"resources","permission_key":"READ"}]'::jsonb,
 'the common offer does not require the recipient to hold the parent Resources permission');
SELECT public.assert_case(jsonb_array_length(public.p6_admin_access_delegation_options_for_object(
 :'org',:'director','resources.staffing',:'other_dossier_project')->'options')=0,'the neighboring object cannot receive the candidate');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''40 minutes'')',
 :'org','create',:'director','Do not outlive Project READ','resources','READ','resources.staffing',:'staffing_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'director','Scoped staffing aggregate review',
 'resources','READ','resources.staffing',:'staffing_project',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS staffing_grant \gset
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_case(public.p6one_project_staffing_capacity(:'org',:'staffing_project','2027-03-01','2027-03-05')
 = '{"periodStart":"2027-03-01","periodEnd":"2027-03-05","scope":"project_staffing","status":"complete","assignedHours":7,"undercoverageHours":5}'::jsonb
 AND NOT public.p6one_authorize(:'org','resources','READ'),
 'only project demand and workload appear, with no person, absence, contractual hours or neighbor assignment');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'other_dossier_project','2027-03-01','2027-03-05'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'outside',:'staffing_project','2027-03-01','2027-03-05'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
SET fixture.aal='aal2';
RESET ROLE;
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings VALUES (:'org',:'director',ARRAY['projects']);
SET ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
RESET ROLE;
DELETE FROM p6one_admin_invite_claim.membership_module_ceilings WHERE organization_id=:'org' AND user_id=:'director';
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'director','resources','READ','project',:'staffing_project','deny',statement_timestamp())
 RETURNING id AS staffing_veto \gset
SET ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
RESET ROLE;
DELETE FROM public.canonical_access_grants WHERE id=:'staffing_veto';
SET ROLE authenticated;
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'staffing_grant',
 'Scoped project staffing consultation complete')->>'revoked_at' IS NOT NULL,'managed grant was revoked');
SET fixture.uid = :'director';
SET fixture.session = :'director_session';
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
RESET ROLE;
SET fixture.uid = :'founder';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
\ir admin-access-delegation-project-staffing-rollback.sql
SELECT public.assert_case(EXISTS(SELECT FROM public.canonical_access_grants WHERE id=:'staffing_grant' AND revoked_at IS NOT NULL),
 'rollback preserves audited grant history');
\echo ADMIN_ACCESS_DELEGATION_PROJECT_STAFFING_ISOLATED_PASS
