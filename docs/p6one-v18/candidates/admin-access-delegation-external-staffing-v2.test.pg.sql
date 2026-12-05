-- Run inside the published-order fixture with the live pause candidate applied.
RESET ROLE;
SELECT current_setting('fixture.uid') AS prior_staffing_uid,current_setting('fixture.session') AS prior_staffing_session,
 current_setting('fixture.aal') AS prior_staffing_aal \gset
\ir admin-access-delegation-pause.sql
\ir admin-scoped-navigation.sql
\ir admin-access-delegation-external-staffing-v2.sql

BEGIN;
SAVEPOINT historical_capacity;
-- Reproduce the historical NEXA-004 REST response using synthetic HR sources.
-- The employee reference matches the already reviewed, bounded Founder fixture.
\set historical_employee '0196edd0-6c0e-47e2-9cb9-8ff494f9b806'
\set historical_site '60000000-0000-4000-8000-000000000240'
\set historical_calendar '60000000-0000-4000-8000-000000000241'
\set historical_schedule '60000000-0000-4000-8000-000000000242'
ALTER TABLE public.hr_employees ADD COLUMN site_id uuid,ADD COLUMN country_code text,
 ADD COLUMN arrival_date date,ADD COLUMN departure_date date,ADD COLUMN employment_status text;
CREATE TABLE public.hr_sites(id uuid,organization_id uuid,country_code text);
CREATE TABLE public.hr_employee_contracts(organization_id uuid,employee_id uuid,work_schedule_id uuid,
 weekly_pattern jsonb,weekly_work_pattern jsonb,is_primary boolean,status text,start_date date,end_date date);
CREATE TABLE public.hr_holiday_calendars(id uuid,organization_id uuid,site_id uuid,country_code text,
 is_default boolean,is_active boolean,created_at timestamptz);
CREATE TABLE public.hr_holidays(organization_id uuid,calendar_id uuid,holiday_date date,is_working_day boolean,hours_override numeric);
CREATE TABLE public.hr_work_schedules(id uuid,organization_id uuid,monday_hours numeric,tuesday_hours numeric,
 wednesday_hours numeric,thursday_hours numeric,friday_hours numeric);
CREATE TABLE public.hr_absence_requests(organization_id uuid,employee_id uuid,absence_type_id uuid,
 start_date date,end_date date,start_period text,end_period text,status text);
CREATE TABLE public.hr_absence_types(id uuid,organization_id uuid,reduces_capacity boolean,hr_review_is_blocking boolean);
INSERT INTO public.hr_employees(id,organization_id,first_name,last_name,is_active,site_id,country_code,employment_status)
 VALUES (:'historical_employee',:'org','Synthetic','Capacity',true,:'historical_site','FR','active');
INSERT INTO public.hr_sites VALUES (:'historical_site',:'org','FR');
INSERT INTO public.hr_holiday_calendars VALUES (:'historical_calendar',:'org',:'historical_site','FR',true,true,statement_timestamp());
INSERT INTO public.hr_work_schedules VALUES (:'historical_schedule',:'org',8,0,8,0,8);
INSERT INTO public.hr_employee_contracts VALUES
 (:'org',:'historical_employee',:'historical_schedule',NULL,NULL,true,'active','2027-01-01',NULL);
DELETE FROM public.project_staffing_assignments WHERE organization_id=:'org' AND project_id=:'staffing_project';
UPDATE public.project_staffing_needs SET requested_hours=16 WHERE organization_id=:'org' AND project_id=:'staffing_project';
INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,assignment_status,staffing_need_id,planned_hours,start_date,end_date)
 VALUES (gen_random_uuid(),:'org',:'staffing_project',:'historical_employee','planned','50000000-0000-4000-8000-000000000250',8,'2027-03-01','2027-03-05');
INSERT INTO public.canonical_role_permissions(role_key,module_key,permission_key)
 VALUES ('member','resources','READ') ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'writer','projects','READ','project',:'staffing_project','allow',statement_timestamp()-interval '10 minutes');
\set historical_response '{"periodStart":"2027-03-01","periodEnd":"2027-03-05","contractualHours":24,"absenceHours":0,"netHours":24,"assignedHours":8,"availableHours":16,"undercoverageHours":8,"status":"complete"}'
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'writer';
SET LOCAL fixture.session = :'writer_session';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6one_authorize(:'org','resources','READ','tenant',NULL)
 AND public.p6one_project_staffing_capacity(:'org',:'staffing_project','2027-03-01','2027-03-05')=:'historical_response'::jsonb,
 'historical writer AAL2 still receives the full REST response, 24 net hours, 8 assigned and 8 unfilled');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6one_project_staffing_capacity(:'org',:'staffing_project','2027-03-01','2027-03-05')=:'historical_response'::jsonb,
 'original date-bound Founder AAL2 fixture still receives the full REST response');
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-02','2027-03-05'),'42501');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6one_project_staffing_capacity(%L,%L,%L,%L)',
 :'org',:'staffing_project','2027-03-01','2027-03-05'),'42501');
ROLLBACK TO historical_capacity;
\set other_staffing '0678dde3-ffd2-4134-b06c-e4d643911593'
\set staffing_need '50000000-0000-4000-8000-000000000593'
INSERT INTO public.project_projects(id,organization_id,code,name,status)
 VALUES (:'other_staffing',:'org','PRJ-FIXTURE-STAFF-NEW','Project with no fixed fixture UUID','active');
\set wbs_person '60000000-0000-4000-8000-000000000594'
\set wbs_task '50000000-0000-4000-8000-000000000594'
INSERT INTO public.hr_employees(id,organization_id,first_name,last_name,is_active)
 VALUES (:'wbs_person',:'org','Collaborateur','QA WBS',true);
INSERT INTO public.project_tasks(id,organization_id,project_id,code,name,assignee_employee_id)
 VALUES (:'wbs_task',:'org',:'other_staffing','QA-WBS','Vérifier la responsabilité WBS',:'wbs_person');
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
SELECT public.p6_project_record_detail(:'org',:'other_staffing') AS collaborator_detail \gset
SELECT public.assert_case(:'collaborator_detail'::jsonb->'people'
 @> jsonb_build_array(jsonb_build_object('id',:'wbs_person','name','Collaborateur QA WBS'))
 AND :'collaborator_detail'::jsonb #> '{currentSnapshot,tasks}'
 @> jsonb_build_array(jsonb_build_object('id',:'wbs_task','responsibleId',:'wbs_person'))
 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(:'collaborator_detail'::jsonb->'people') person
  CROSS JOIN LATERAL jsonb_object_keys(person) field WHERE field NOT IN ('id','name')),
 'AAL2 governance joins only the authorized WBS task and person display fields');
SELECT public.assert_case(NOT (public.p6_project_record_detail(:'org',:'staffing_project')->'people'
 @> jsonb_build_array(jsonb_build_object('id',:'wbs_person'))),
 'a WBS assignment gives no visibility on a sibling project');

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
\ir admin-access-delegation-external-staffing-v2-rollback.sql
\ir admin-scoped-navigation-rollback.sql
\ir admin-access-delegation-pause-rollback.sql
SET fixture.uid = :'prior_staffing_uid';
SET fixture.session = :'prior_staffing_session';
SET fixture.aal = :'prior_staffing_aal';
\echo ADMIN_ACCESS_DELEGATION_EXTERNAL_STAFFING_PASS
