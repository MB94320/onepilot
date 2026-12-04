-- Publication contract fixture only. No runtime publisher, private reader or scheduled job is installed.
\set ON_ERROR_STOP on
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_contracts()
RETURNS TABLE(scope_key text,module_key text,permission_key text) LANGUAGE sql STABLE AS $$
 SELECT 'resources.absences'::text,'resources'::text,'READ'::text
$$;
CREATE TEMP TABLE fixture_project_absence_history(
 tenant uuid NOT NULL,project uuid NOT NULL,month date NOT NULL,
 status text NOT NULL CHECK(status IN ('observed','unavailable')),
 PRIMARY KEY(tenant,project,month)
);
CREATE FUNCTION pg_temp.reject_absence_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'PUBLICATION_FROZEN' USING ERRCODE='55000'; END $$;
CREATE TRIGGER reject_absence_history_change BEFORE UPDATE OR DELETE OR TRUNCATE ON pg_temp.fixture_project_absence_history
 FOR EACH STATEMENT EXECUTE FUNCTION pg_temp.reject_absence_history_change();
CREATE FUNCTION pg_temp.publish_absences(p_tenant uuid,p_project uuid,p_month date)
RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.fixture_project_absence_history(tenant,project,month,status)
 SELECT p_tenant,p_project,p_month,
    p6one_project_capacity_private.project_absence_signal(p_tenant,p_project,p_month)->>'status'
 ON CONFLICT(tenant,project,month) DO NOTHING
$$;
CREATE FUNCTION p6one_project_capacity_private.project_absence_published(p_tenant uuid,p_project uuid,p_month date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
 v_current_month date:=date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')::date;
 v_status text;
BEGIN
 IF p_month IS NULL OR NOT isfinite(p_month) OR extract(day FROM p_month)<>1
    OR p_month>=v_current_month OR p_month<(v_current_month-interval '12 months')::date
 THEN RAISE EXCEPTION 'RESOURCE_HORIZON_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 SELECT h.status INTO v_status FROM pg_temp.fixture_project_absence_history h
 WHERE h.tenant=p_tenant AND h.project=p_project AND h.month=p_month;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROJECT_ABSENCE_PUBLICATION_UNAVAILABLE' USING ERRCODE='P0002'; END IF;
 RETURN jsonb_build_object('projectId',p_project,'periodMonth',p_month,'status',v_status);
END $$;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.project_absence_published(uuid,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;

\ir admin-project-absence-signal-consumer.sql
SELECT public.fixture_assert(
 has_function_privilege('authenticated','public.p6one_project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('anon','public.p6one_project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6one_project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_capacity_days(uuid,uuid[],date,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_absence_published(uuid,uuid,date)','EXECUTE'),
 'only authenticated can call the bounded adapter; individual capacity and storage remain private');
SELECT (:'month'::date-interval '1 month')::date AS older_month \gset
BEGIN;
SET LOCAL ROLE authenticated;
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'P0002');
ROLLBACK;

SELECT pg_temp.publish_absences(:'tenant',:'project',:'month');
SET ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'month')
 =jsonb_build_object('projectId',:'project'::uuid,'periodMonth',:'month'::date,'status','unavailable'),
 'a published suppressed month is an immutable result, distinct from an absent publication');
RESET ROLE;

BEGIN;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','manager_approved','private-late-approval'
 FROM test_workers WHERE n=3;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='observed',
 'a single late approval changes the non-public live calculation');
SELECT pg_temp.publish_absences(:'tenant',:'project',:'month');
SET LOCAL ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'repeated reads and publish retries cannot expose the change from one late approval');
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'neighbor',:'month'),'42501');
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'other_tenant',:'project',:'month'),'42501');
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'::date+1),'22023');
SET LOCAL fixture.aal='aal1';
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'42501');
ROLLBACK;

BEGIN;
UPDATE public.hr_employee_contracts SET start_date=:'older_month';
INSERT INTO public.project_staffing_assignments
 SELECT gen_random_uuid(),id,:'project',:'tenant',NULL,8,'active',:'older_month',:'older_month'
 FROM test_workers WHERE n<7;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'older_month',:'older_month','full_day','full_day','approved','private-prior-month'
 FROM test_workers WHERE n<=3;
SELECT pg_temp.publish_absences(:'tenant',:'project',:'older_month');
SET LOCAL ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'older_month')
 =jsonb_build_object('projectId',:'project'::uuid,'periodMonth',:'older_month'::date,'status','observed'),
 'a valid month publishes exactly three public fields');
RESET ROLE;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'older_month',:'older_month','full_day','full_day','approved','private-fourth-late-approval'
 FROM test_workers WHERE n=4;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'older_month')->>'status'='unavailable',
 'late data can also suppress the live calculation');
SELECT pg_temp.publish_absences(:'tenant',:'project',:'older_month');
SET LOCAL ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'older_month')->>'status'='observed',
 'the published positive result remains stable');
ROLLBACK;

SELECT public.fixture_denied('UPDATE pg_temp.fixture_project_absence_history SET status=''observed''','55000');
SELECT public.fixture_denied('DELETE FROM pg_temp.fixture_project_absence_history','55000');
SELECT public.fixture_denied('TRUNCATE pg_temp.fixture_project_absence_history','55000');
BEGIN;
DELETE FROM public.fixture_scope;
SET LOCAL ROLE authenticated;
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'42501');
ROLLBACK;
\ir admin-project-absence-signal-consumer-rollback.sql
DROP FUNCTION p6one_admin_access_delegation.project_submodule_contracts();
SELECT public.fixture_assert(to_regprocedure('public.p6one_project_absence_signal(uuid,uuid,date)') IS NULL
 AND p6one_project_capacity_private.project_absence_published(:'tenant',:'project',:'month')->>'status'='unavailable',
 'adapter rollback removes exposed callable and preserves the immutable publication');
DROP FUNCTION p6one_project_capacity_private.project_absence_published(uuid,uuid,date);
\echo ADMIN_PROJECT_ABSENCE_FROZEN_CONSUMER_PASS
