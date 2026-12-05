-- The common authorization remains a fixture. Storage, publication, and consumer are real SQL.
\set ON_ERROR_STOP on
CREATE FUNCTION p6one_admin_access_delegation.project_submodule_contracts()
RETURNS TABLE(scope_key text,module_key text,permission_key text) LANGUAGE sql STABLE AS $$
 SELECT 'resources.absences'::text,'resources'::text,'READ'::text
$$;
\ir admin-project-absence-signal-publication.sql
\ir admin-project-absence-signal-consumer.sql

SELECT public.fixture_assert(
 has_function_privilege('authenticated','public.p6one_project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('anon','public.p6one_project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6one_project_absence_signal(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_capacity_days(uuid,uuid[],date,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_absence_observation(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.project_absence_published(uuid,uuid,date)','EXECUTE')
 AND NOT has_function_privilege('authenticated','p6one_project_capacity_private.publish_project_absences(uuid,date)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_project_capacity_private.publish_project_absences(uuid,date)','EXECUTE')
 AND NOT has_table_privilege('authenticated','p6one_project_capacity_private.project_absence_publications','SELECT')
 AND NOT has_table_privilege('service_role','p6one_project_capacity_private.project_absence_publications','SELECT'),
 'the bounded consumer alone is exposed; publishers, storage, and individual calculation remain private');
SELECT (:'month'::date-interval '1 month')::date AS older_month \gset

SET ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'a missing publication has the same response shape as a suppressed cohort');
RESET ROLE;

BEGIN;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','manager_approved','private-third'
 FROM test_workers WHERE n=3;
INSERT INTO public.project_staffing_assignments
 SELECT gen_random_uuid(),id,:'neighbor',:'tenant',NULL,8,'active',:'month',:'month'
 FROM test_workers WHERE n=1;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='observed',
 'the live private diagnostic alone would observe the overlapping project');
SELECT public.fixture_assert(p6one_project_capacity_private.publish_project_absences(:'tenant',:'month'),
 'overlapping project cohorts are considered together at initial publication');
SELECT public.fixture_assert(outcomes->>:'project'='unavailable' AND outcomes->>:'neighbor'='unavailable',
 'a participant booked on two projects suppresses both monthly signals')
FROM p6one_project_capacity_private.project_absence_publications;
ROLLBACK;

BEGIN;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','manager_approved','private-third'
 FROM test_workers WHERE n=3;
SELECT public.fixture_assert(p6one_project_capacity_private.publish_project_absences(:'tenant',:'month'),
 'the prior closed month can be published');
SET LOCAL ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'month')
 =jsonb_build_object('projectId',:'project'::uuid,'periodMonth',:'month'::date,'status','observed'),
 'a sufficient disjoint cohort publishes exactly three public fields');
RESET ROLE;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','approved','private-fourth-late-approval'
 FROM test_workers WHERE n=4;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'a fourth approval changes the live private result');
SELECT public.fixture_assert(NOT p6one_project_capacity_private.publish_project_absences(:'tenant',:'month'),
 'a repeat publication cannot overwrite a positive status');
SET LOCAL ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'month')->>'status'='observed',
 'the publicly observed result is immutable');
ROLLBACK;

SELECT public.fixture_assert(p6one_project_capacity_private.publish_project_absences(:'tenant',:'month'),
 'a suppressed closed month is also persisted');
SELECT public.fixture_denied(format('SELECT p6one_project_capacity_private.publish_project_absences(%L,%L)',:'tenant',:'older_month'),'22023');
BEGIN;
INSERT INTO public.hr_absence_requests
 SELECT :'tenant',id,:'absence_type',:'month',:'month','full_day','full_day','manager_approved','private-late-approval'
 FROM test_workers WHERE n=3;
SELECT public.fixture_assert(p6one_project_capacity_private.project_absence_signal(:'tenant',:'project',:'month')->>'status'='observed',
 'one late approval flips the non-public live calculation');
SELECT public.fixture_assert(NOT p6one_project_capacity_private.publish_project_absences(:'tenant',:'month'),
 'a repeat publication cannot overwrite a suppressed status');
SET LOCAL ROLE authenticated;
SELECT public.fixture_assert(public.p6one_project_absence_signal(:'tenant',:'project',:'month')->>'status'='unavailable',
 'repeated reads and publish retries cannot expose the late approval');
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'neighbor',:'month'),'42501');
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'other_tenant',:'project',:'month'),'42501');
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'::date+1),'22023');
SET LOCAL fixture.aal='aal1';
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'42501');
ROLLBACK;

SELECT public.fixture_denied('UPDATE p6one_project_capacity_private.project_absence_publications SET outcomes=''{}''','55000');
SELECT public.fixture_denied('DELETE FROM p6one_project_capacity_private.project_absence_publications','55000');
SELECT public.fixture_denied('TRUNCATE p6one_project_capacity_private.project_absence_publications','55000');
BEGIN;
DELETE FROM public.fixture_scope;
SET LOCAL ROLE authenticated;
SELECT public.fixture_denied(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'tenant',:'project',:'month'),'42501');
ROLLBACK;

\ir admin-project-absence-signal-consumer-rollback.sql
\ir admin-project-absence-signal-publication-rollback.sql
SELECT public.fixture_assert(to_regprocedure('public.p6one_project_absence_signal(uuid,uuid,date)') IS NULL
 AND to_regprocedure('p6one_project_capacity_private.publish_project_absences(uuid,date)') IS NULL
 AND EXISTS(SELECT FROM p6one_project_capacity_private.project_absence_publications WHERE organization_id=:'tenant' AND period_month=:'month'),
 'rollback removes callable functions and preserves immutable history');
\ir admin-project-absence-signal-publication.sql
SELECT public.fixture_assert(NOT p6one_project_capacity_private.publish_project_absences(:'tenant',:'month'),
 'reinstallation cannot reissue an already published month');
\ir admin-project-absence-signal-publication-rollback.sql
DROP FUNCTION p6one_admin_access_delegation.project_submodule_contracts();
\echo ADMIN_PROJECT_ABSENCE_FROZEN_CONSUMER_PASS
