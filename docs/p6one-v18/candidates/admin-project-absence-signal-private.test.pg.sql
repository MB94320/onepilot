\set ON_ERROR_STOP on
-- Run only in a fresh PostgreSQL 17 database without network access.
-- Stage staffing-capacity-definition.fixture.sql from the exact published Staffing definition.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_project_capacity_private;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE TABLE fixture_scope(tenant uuid, project uuid, actor uuid, scope text);
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_read(p_tenant uuid,p_project uuid,p_scope text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.fixture_scope s
   WHERE s.tenant=p_tenant AND s.project=p_project AND s.actor=auth.uid() AND s.scope=p_scope)
$$;
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_veto(uuid,uuid,text,uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text DEFAULT NULL,uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text,suspended_at timestamptz,
 revoked_at timestamptz,starts_at timestamptz,ends_at timestamptz);
CREATE TABLE public.project_projects(id uuid,organization_id uuid,archived_at timestamptz);
CREATE TABLE public.project_staffing_assignments(id uuid,employee_id uuid,project_id uuid,organization_id uuid,
 staffing_need_id uuid,planned_hours numeric,assignment_status text,start_date date,end_date date);
CREATE TABLE public.project_staffing_needs(id uuid,organization_id uuid,project_id uuid,
 requested_hours numeric,start_date date,end_date date,staffing_status text);
CREATE TABLE public.hr_employees(id uuid,organization_id uuid,site_id uuid,country_code text,is_active boolean,
 employment_status text,arrival_date date,departure_date date);
CREATE TABLE public.hr_sites(id uuid,organization_id uuid,country_code text);
CREATE TABLE public.hr_employee_contracts(organization_id uuid,employee_id uuid,work_schedule_id uuid,
 weekly_pattern jsonb,weekly_work_pattern jsonb,is_primary boolean,status text,start_date date,end_date date);
CREATE TABLE public.hr_holiday_calendars(id uuid,organization_id uuid,site_id uuid,country_code text,
 is_default boolean,is_active boolean,created_at timestamptz);
CREATE TABLE public.hr_holidays(organization_id uuid,calendar_id uuid,holiday_date date,is_working_day boolean,hours_override numeric);
CREATE TABLE public.hr_work_schedules(id uuid,organization_id uuid,sunday_hours numeric,monday_hours numeric,
 tuesday_hours numeric,wednesday_hours numeric,thursday_hours numeric,friday_hours numeric,saturday_hours numeric);
CREATE TABLE public.hr_absence_requests(organization_id uuid,employee_id uuid,absence_type_id uuid,
 start_date date,end_date date,start_period text,end_period text,status text,private_reason text);
CREATE TABLE public.hr_absence_types(id uuid,organization_id uuid,reduces_capacity boolean,hr_review_is_blocking boolean);
CREATE FUNCTION public.fixture_assert(p_pass boolean,p_case text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_pass IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAILED: %',p_case; END IF; END
$$;
CREATE FUNCTION public.fixture_denied(p_command text,p_code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE p_command;
 EXCEPTION WHEN OTHERS THEN IF SQLSTATE=p_code THEN RETURN; END IF; RAISE; END;
 RAISE EXCEPTION 'Expected refusal %',p_code;
END $$;

\set tenant 'd3600000-0000-4000-8002-000000000000'
\set project '0678dde3-ffd2-4134-b06c-e4d64391151d'
\set neighbor '0678dde3-ffd2-4134-b06c-e4d64391151e'
\set other_tenant 'd3600000-0000-4000-8002-000000000001'
\set actor '00000000-0000-4000-8000-000000000086'
\set schedule '00000000-0000-4000-8000-000000000087'
\set absence_type '00000000-0000-4000-8000-000000000088'
SELECT ((date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')-interval '1 month')::date) AS month,
 (date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')::date-1) AS month_end \gset
SET fixture.uid=:'actor';
SET fixture.aal='aal2';
INSERT INTO public.fixture_scope VALUES (:'tenant',:'project',:'actor','resources.absences');
INSERT INTO public.organization_members VALUES (:'tenant',:'actor','member','active',NULL,NULL,now()-interval '1 day',NULL);
INSERT INTO public.project_projects VALUES (:'project',:'tenant',NULL),(:'neighbor',:'tenant',NULL);
INSERT INTO public.hr_holiday_calendars VALUES (gen_random_uuid(),:'tenant',NULL,'FR',true,true,now());
INSERT INTO public.hr_work_schedules VALUES (:'schedule',:'tenant',8,8,8,8,8,8,8);
INSERT INTO public.hr_absence_types VALUES (:'absence_type',:'tenant',true,false);
CREATE TEMP TABLE test_workers AS SELECT n,gen_random_uuid() AS id FROM generate_series(1,7) n;
INSERT INTO public.hr_employees SELECT id,:'tenant',NULL,'FR',true,'active',NULL,NULL FROM test_workers;
INSERT INTO public.hr_employee_contracts
 SELECT :'tenant',id,:'schedule',NULL,NULL,true,'active',:'month',NULL FROM test_workers;
INSERT INTO public.project_staffing_assignments
 SELECT gen_random_uuid(),id,CASE WHEN n=7 THEN :'neighbor'::uuid ELSE :'project'::uuid END,:'tenant',NULL,8,
 'active',:'month',:'month' FROM test_workers;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','approved','private-'||n
 FROM test_workers WHERE n IN (1,2,7);
-- This unrelated tenant and this later unbooked day must not contribute.
INSERT INTO public.hr_absence_requests
 SELECT :'other_tenant',id,:'absence_type',:'month',:'month','full_day','full_day','approved','wrong tenant'
 FROM test_workers WHERE n=3;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month'::date+1,:'month'::date+1,'full_day','full_day','approved','outside booking'
 FROM test_workers WHERE n=3;
\ir staffing-capacity-definition.fixture.sql
SELECT p6one_project_capacity_private.staffing_capacity(:'tenant',:'project',:'month',:'month_end') AS before \gset
\ir admin-project-absence-signal-private.sql
SELECT public.fixture_assert(p6one_project_capacity_private.staffing_capacity(:'tenant',:'project',:'month',:'month_end')=:'before'::jsonb,
 'existing full Staffing calculation is identical after extraction');
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'two contributors, neighbor, other tenant and unbooked date do not make a releasable signal');
BEGIN;
INSERT INTO public.project_staffing_assignments
 SELECT gen_random_uuid(),id,:'project',:'tenant',NULL,0,'active',:'month'::date+1,:'month'::date+1
 FROM test_workers WHERE n=3;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'a positive booking on one day and a zero-hour booking on the absent day cannot create a third impacted contributor');
ROLLBACK;

INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','manager_approved','private-third'
 FROM test_workers WHERE n=3;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')
 =jsonb_build_object('projectId',:'project'::uuid,'periodMonth',:'month'::date,'status','observed'),
 'separate affected and unaffected cohorts of three yield the exact non-nominative three-field contract');
BEGIN;
DELETE FROM public.hr_employee_contracts WHERE employee_id=(SELECT id FROM test_workers WHERE n=6);
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'a missing canonical contract suppresses the signal');
ROLLBACK;
BEGIN;
UPDATE public.project_staffing_assignments SET planned_hours=NULL WHERE employee_id=(SELECT id FROM test_workers WHERE n=6);
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'incomplete project bookings do not reduce the cohort silently');
ROLLBACK;
BEGIN;
INSERT INTO public.project_staffing_assignments
 SELECT gen_random_uuid(),w.id,:'project',:'tenant',NULL,8,'active',:'month',:'month'
 FROM test_workers w CROSS JOIN generate_series(1,1000) copies WHERE w.n=1;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'booking bound never exposes a truncated result');
ROLLBACK;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','approved','private-fourth'
 FROM test_workers WHERE n=4;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'small complementary cohort is suppressed too');
SELECT public.fixture_denied(format('SELECT p6one_project_capacity_private.project_absence_signal(%L,%L,%L)',:'tenant',:'neighbor',:'month'),'42501');
SELECT public.fixture_denied(format('SELECT p6one_project_capacity_private.project_absence_signal(%L,%L,%L)',:'other_tenant',:'project',:'month'),'42501');
SELECT public.fixture_denied(format('SELECT p6one_project_capacity_private.project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'::date+1),'22023');
SET fixture.aal='aal1';
SELECT public.fixture_denied(format('SELECT p6one_project_capacity_private.project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'42501');
SET fixture.aal='aal2';
DELETE FROM public.fixture_scope;
SELECT public.fixture_denied(format('SELECT p6one_project_capacity_private.project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'42501');
SELECT public.fixture_assert(NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_capacity_days(uuid,uuid[],date,date)','EXECUTE')
 AND NOT has_function_privilege('anon','p6one_project_capacity_private.project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_project_capacity_private.project_capacity_days(uuid,uuid[],date,date)','EXECUTE'),
 'no additional callable RPC or raw calculation');
SELECT p6one_project_capacity_private.staffing_capacity(:'tenant',:'project',:'month',:'month_end') AS before_rollback \gset
\ir admin-project-absence-signal-private-rollback.sql
SELECT public.fixture_assert(p6one_project_capacity_private.staffing_capacity(:'tenant',:'project',:'month',:'month_end')=:'before_rollback'::jsonb
 AND to_regprocedure('p6one_project_capacity_private.project_absence_signal(uuid,uuid,date)') IS NULL
 AND to_regprocedure('p6one_project_capacity_private.project_capacity_days(uuid,uuid[],date,date)') IS NULL,
 'rollback removes both private routines and restores the original calculation');
\echo ADMIN_PROJECT_ABSENCE_PRIVATE_SIGNAL_PASS
