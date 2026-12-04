-- Run inside the published-order fixture with the live pause candidate applied.
RESET ROLE;
SELECT current_setting('fixture.uid') AS prior_staffing_uid,current_setting('fixture.session') AS prior_staffing_session,
 current_setting('fixture.aal') AS prior_staffing_aal \gset
\ir admin-access-delegation-pause.sql
\ir admin-scoped-navigation.sql
\ir admin-access-delegation-external-staffing.sql

BEGIN;
\set other_staffing '0678dde3-ffd2-4134-b06c-e4d643911593'
\set staffing_need '50000000-0000-4000-8000-000000000593'
INSERT INTO public.project_projects(id,organization_id,code,name,status)
 VALUES (:'other_staffing',:'org','PRJ-FIXTURE-STAFF-NEW','Project with no fixed fixture UUID','active');
INSERT INTO public.project_staffing_needs VALUES (:'staffing_need',:'org',:'other_staffing',11,'2027-03-01','2027-03-05','open');
INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,assignment_status,staffing_need_id,planned_hours,start_date,end_date)
 VALUES (gen_random_uuid(),:'org',:'other_staffing',:'person','planned',:'staffing_need',6,'2027-03-01','2027-03-05');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Grant the planning slice independently',
 'projects','READ','projects.planning',:'other_staffing',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS external_planning_grant \gset
-- The legacy WBS issuance fixture needs a Projects role catalogue entry.
-- Remove it only after issuance to qualify Staffing without tenant Projects READ.
RESET ROLE;
DELETE FROM public.canonical_role_permissions
 WHERE role_key='external' AND module_key='projects' AND permission_key='READ';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external','resources.staffing',:'other_staffing')->'options'
 ='[]'::jsonb,'a WBS grant alone cannot qualify Staffing');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''10 minutes'')',
 :'org','create',:'external','Staffing without independent Project READ','resources','READ','resources.staffing',:'other_staffing'),'42501');
SELECT public.p6_admin_project_role_assignment(:'org','create',:'external','Provide independent exact Project READ',
 :'other_staffing','member',NULL,statement_timestamp()+interval '20 minutes')->>'id' AS external_staffing_role \gset
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external','resources.staffing',:'other_staffing')->'options'
 @> '[{"scope_key":"resources.staffing","module_key":"resources","permission_key":"READ"}]'::jsonb,
 'the project role and tenant provide the exact aggregate offer on a non-fixture project');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''35 minutes'')',
 :'org','create',:'external','Reject expiry beyond the independent role','resources','READ','resources.staffing',:'other_staffing'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Read only the two project aggregates',
 'resources','READ','resources.staffing',:'other_staffing',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS external_staffing_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'external')->'grant_ids'
 @> jsonb_build_array(:'external_staffing_grant') AND public.p6_admin_access_delegation_read(:'org',:'external_staffing_grant')->>'scope_key'='resources.staffing',
 'managed readback exposes that exact grant to authorized administration');
SELECT public.assert_case(public.p6_project_record_detail(:'org',:'other_staffing')->'people'
 @> jsonb_build_array(jsonb_build_object('id',:'person')),
 'the authorized existing governance reader still sees personnel linked to the exact project');

SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(
 public.p6one_project_staffing_capacity(:'org',:'other_staffing','2027-03-01','2027-03-05')
 = '{"periodStart":"2027-03-01","periodEnd":"2027-03-05","scope":"project_staffing","status":"complete","assignedHours":6,"undercoverageHours":5}'::jsonb
 AND NOT public.p6one_authorize(:'org','resources','READ')
 AND NOT public.p6one_authorize(:'org','projects','READ','tenant',NULL)
 AND public.p6_scoped_navigation(:'org')->'staffing_destinations' @> jsonb_build_array(jsonb_build_object('project_id',:'other_staffing'))
 AND public.p6_scoped_navigation(:'org')->>'project_scope_only'='true',
 'exact external aggregate and discoverability without the parent Resources entitlement or personal fields');
SAVEPOINT tenant_projects;
RESET ROLE;
INSERT INTO public.canonical_role_permissions(role_key,module_key,permission_key)
 VALUES ('external','projects','READ');
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','tenant',NULL)
 AND public.p6_scoped_navigation(:'org')->>'project_scope_only'='false'
 AND public.p6_scoped_navigation(:'org')->'staffing_destinations' @> jsonb_build_array(jsonb_build_object('project_id',:'other_staffing'))
 AND NOT public.p6one_authorize(:'org','resources','READ','tenant',NULL),
 'an independently authorized tenant Projects menu coexists with the exact Staffing link without opening RH');
ROLLBACK TO tenant_projects;
SELECT public.assert_case(public.p6_project_record_detail(:'org',:'other_staffing')->'people'='[]'::jsonb
 AND public.p6_project_record_detail(:'org',:'other_staffing')#>>'{currentSnapshot,project,id}'=:'other_staffing',
 'the actual governance fallback preserves Project references but suppresses named people for Externe');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'outside',:'other_staffing','2027-03-01','2027-03-05'),'42501');
SELECT public.assert_case(public.p6_scoped_navigation(:'outside') IS NULL,'tenant neighbor remains undiscoverable');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'other_staffing','2027-03-01','2027-03-05'),'42501');
SELECT public.assert_case(public.p6_scoped_navigation(:'org') IS NULL,'AAL1 discovers nothing');
SET LOCAL fixture.aal='aal2';

SAVEPOINT expired_role;
RESET ROLE;
UPDATE p6one_admin_project_roles.assignments SET starts_at=statement_timestamp()-interval '1 hour',
 ends_at=statement_timestamp()-interval '1 second' WHERE id=:'external_staffing_role';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'other_staffing','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO expired_role;
-- Restore the legacy WBS catalogue precondition for the independent readback.
RESET ROLE;
INSERT INTO public.canonical_role_permissions(role_key,module_key,permission_key)
 VALUES ('external','projects','READ');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_project_role_assignment(:'org','revoke',:'external_staffing_role','Remove only the continuous project role')->>'status';
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(public.p6_scoped_navigation(:'org')->'staffing_destinations' IS NULL
 AND public.p6_scoped_navigation(:'org')->'destinations' @> jsonb_build_array(jsonb_build_object('project_id',:'other_staffing')),
 'revoking exact Project READ removes Staffing discovery while preserving independent WBS');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'other_staffing','2027-03-01','2027-03-05'),'42501');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'external_staffing_grant','Revoke only the aggregate grant')->>'id';
ROLLBACK;
\ir admin-access-delegation-external-staffing-rollback.sql
\ir admin-scoped-navigation-rollback.sql
\ir admin-access-delegation-pause-rollback.sql
SET fixture.uid = :'prior_staffing_uid';
SET fixture.session = :'prior_staffing_session';
SET fixture.aal = :'prior_staffing_aal';
\echo ADMIN_ACCESS_DELEGATION_EXTERNAL_STAFFING_PASS
