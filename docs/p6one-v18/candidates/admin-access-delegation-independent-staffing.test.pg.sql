-- Run after the Staffing V2 tests and before the exact-object rollback.
RESET ROLE;
\ir admin-access-delegation-independent-staffing.sql

BEGIN;
\set independent_project '0678dde3-ffd2-4134-b06c-e4d643911594'
\set independent_need '50000000-0000-4000-8000-000000000594'
DELETE FROM public.canonical_role_permissions
 WHERE role_key='external' AND module_key='projects' AND permission_key='READ';
INSERT INTO public.project_projects(id,organization_id,code,name,status)
 VALUES (:'independent_project',:'org','PRJ-STAFF-DIRECT','Exact staffing fixture','active');
INSERT INTO public.project_tasks(id,organization_id,project_id)
 VALUES ('70000000-0000-4000-8000-000000000731',:'org',:'independent_project');
INSERT INTO public.project_dependencies(id,organization_id,project_id)
 VALUES ('70000000-0000-4000-8000-000000000732',:'org',:'independent_project');
INSERT INTO public.project_staffing_needs VALUES (:'independent_need',:'org',:'independent_project',11,'2027-03-01','2027-03-05','open');
INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,assignment_status,staffing_need_id,planned_hours,start_date,end_date)
 VALUES (gen_random_uuid(),:'org',:'independent_project',:'person','planned',:'independent_need',6,'2027-03-01','2027-03-05');

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external',
 'resources.staffing',:'independent_project')->'options' @> '[{"scope_key":"resources.staffing","permission_key":"READ"}]',
 'the project is within the issuer scope and the exact Staffing offer is independently available');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)', :'org',
 'create',:'external','Reject unbounded independent staffing','resources','READ','resources.staffing',:'independent_project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''3 hours'')',
 :'org','create',:'external','Reject beyond bounded offer','resources','READ','resources.staffing',:'independent_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult an exact project aggregate',
 'resources','READ','resources.staffing',:'independent_project',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS independent_grant \gset

SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(public.p6one_project_staffing_capacity(:'org',:'independent_project','2027-03-01','2027-03-05')
 = '{"periodStart":"2027-03-01","periodEnd":"2027-03-05","scope":"project_staffing","status":"complete","assignedHours":6,"undercoverageHours":5}'::jsonb
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'independent_project')
 AND NOT public.p6one_authorize(:'org','projects','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','projects','WRITE','project',:'independent_project')
 AND NOT public.p6one_authorize(:'org','finance','READ','project',:'independent_project')
 AND NOT public.p6one_authorize(:'org','resources','READ','tenant',NULL),
 'the exact aggregate authorizes no generic Project, Finance or Resources READ and no WRITE');
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.project_tasks WHERE project_id=:'independent_project')
 AND NOT EXISTS(SELECT FROM public.project_dependencies WHERE project_id=:'independent_project'),
 'the RLS-protected task and dependency sources remain outside the scope');
SELECT public.assert_throws(format('SELECT public.p6_project_record_detail(%L,%L)', :'org',:'independent_project'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'outside',:'independent_project','2027-03-01','2027-03-05'),'42501');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
SET LOCAL fixture.aal='aal2';

SAVEPOINT inactive_issuer;
RESET ROLE;
UPDATE public.organization_members SET suspended_at=statement_timestamp()
 WHERE organization_id=:'org' AND user_id=:'founder';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO inactive_issuer;
SAVEPOINT expired_rule;
RESET ROLE;
UPDATE public.canonical_access_grants SET starts_at=statement_timestamp()-interval '2 minutes',
 ends_at=statement_timestamp()-interval '1 minute' WHERE id=:'independent_grant';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO expired_rule;
SAVEPOINT explicit_refusal;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'external','projects','READ','project',:'independent_project','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO explicit_refusal;
SAVEPOINT missing_licence;
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=false WHERE entitlement_key='module.projects';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO missing_licence;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'independent_grant','Remove the exact temporary staffing grant')->>'id';

RESET ROLE;
INSERT INTO public.canonical_role_permissions(role_key,module_key,permission_key)
 VALUES ('tenant_admin','resources','READ'),('tenant_admin','resources','SHARE') ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES (:'org',:'admin','projects','READ','project',:'independent_project','allow',statement_timestamp()-interval '1 minute',statement_timestamp()+interval '25 minutes')
 RETURNING id AS issuer_project_read \gset
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at)
 VALUES (:'org',:'admin','resources','READ','project',:'independent_project','allow',statement_timestamp()-interval '1 minute',statement_timestamp()+interval '25 minutes'),
 (:'org',:'admin','resources','SHARE','project',:'independent_project','allow',statement_timestamp()-interval '1 minute',statement_timestamp()+interval '25 minutes');
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'admin';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''30 minutes'')',
 :'org','create',:'external','Reject beyond the independent issuer project read','resources','READ','resources.staffing',:'independent_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Independent aggregate with timed issuer rights',
 'resources','READ','resources.staffing',:'independent_project',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS ordinary_issuer_grant \gset
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_case(public.p6one_project_staffing_capacity(:'org',:'independent_project','2027-03-01','2027-03-05')
 ->>'scope'='project_staffing','an ordinary administrator with continuous independent Project and Resources authority can issue the aggregate');
SAVEPOINT issuer_share_denied;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'admin','resources','SHARE','project',:'independent_project','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO issuer_share_denied;
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE organization_id=:'org' AND id=:'issuer_project_read';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'independent_project','2027-03-01','2027-03-05'),'42501');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'ordinary_issuer_grant','Remove the rule after issuer authority was revoked')->>'id';
ROLLBACK;
\ir admin-access-delegation-independent-staffing-rollback.sql
\echo ADMIN_ACCESS_DELEGATION_INDEPENDENT_STAFFING_PASS
