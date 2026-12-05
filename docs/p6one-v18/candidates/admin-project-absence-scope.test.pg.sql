-- Runs in the ProjectBusinessObjects fixture after the real delegation chain.
RESET ROLE;
\ir admin-project-absence-signal-publication.sql
\ir admin-project-absence-scope.sql
\ir admin-project-absence-signal-consumer.sql

\set absence_project '70000000-0000-4000-8000-000000000931'
\set sibling_project '70000000-0000-4000-8000-000000000932'
SELECT (date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')-interval '1 month')::date AS report_month \gset
INSERT INTO public.project_projects(id,organization_id,code,name,status) VALUES
 (:'absence_project',:'org','ABS-QA','Synthetic absence project','active'),
 (:'sibling_project',:'org','ABS-QA-SIBLING','Synthetic sibling project','active');

BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Independent project read before scoped Absences',
 'projects','READ','project',:'absence_project',p_ends_at=>statement_timestamp()+interval '30 minutes')->>'id' AS prerequisite_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'writer','resources.absences',:'absence_project')->'options'
 ='[]'::jsonb,'an unpublished project exposes no exact Absences offer');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''10 minutes'')',
 :'org','create',:'writer','Reject unpublished collective data','resources','READ','resources.absences',:'absence_project'),'42501');
RESET ROLE;
-- The separate publication fixture qualifies the derivation of this aggregate.
INSERT INTO p6one_project_capacity_private.project_absence_publications(organization_id,period_month,outcomes)
 VALUES(:'org',:'report_month',jsonb_build_object(:'absence_project','observed'));
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'writer','resources.absences',:'absence_project')->'options'
 @> '[{"scope_key":"resources.absences","module_key":"resources","permission_key":"READ"}]'::jsonb,
 'a tenant publication enables the bounded Absences READ offer');
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Independent sibling project read before scoped Absences',
 'projects','READ','project',:'sibling_project',p_ends_at=>statement_timestamp()+interval '30 minutes')->>'id' AS sibling_prerequisite_grant \gset
SELECT public.assert_case(
 public.p6_admin_access_delegation_options_for_object(:'org',:'writer','resources.absences',:'sibling_project')->'options'
 @> '[{"scope_key":"resources.absences","module_key":"resources","permission_key":"READ"}]'::jsonb,
 'the object offer does not reveal whether the sibling has a cohort in the tenant publication');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''10 minutes'')',
 :'org','create',:'external','Reject confidential Absences for external account','resources','READ','resources.absences',:'absence_project'),'42501');
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Read collective Absences for this project only',
 'resources','READ','resources.absences',:'absence_project',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS absence_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_managed(:'org',:'writer')->'grant_ids'
 ? :'absence_grant','the standard management lifecycle registers the Absences delegation');

SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6one_project_absence_signal(:'org',:'absence_project',:'report_month')
  =jsonb_build_object('projectId',:'absence_project'::uuid,'periodMonth',:'report_month'::date,'status','observed')
 AND public.p6_scoped_navigation(:'org')->'absence_destinations' @>
  jsonb_build_array(jsonb_build_object('scope','resources.absences','project_id',:'absence_project'))
 AND public.p6one_authorize(:'org','resources','READ','resources.absences',:'absence_project')
 AND NOT public.p6one_authorize(:'org','resources','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','resources','WRITE','resources.absences',:'absence_project'),
 'one published report and one destination are available, without parent RH access or mutation');
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'sibling_project',:'report_month'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'outside',:'absence_project',:'report_month'),'42501');
SAVEPOINT prerequisite_expired;
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE id=:'prerequisite_grant';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SELECT public.assert_case((public.p6_scoped_navigation(:'org')->'absence_destinations') IS NULL,
 'removing the exact project prerequisite removes the collective consultation');
ROLLBACK TO prerequisite_expired;
SAVEPOINT veto;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'writer','resources','READ','resources.absences',:'absence_project','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SELECT public.assert_case((public.p6_scoped_navigation(:'org')->'absence_destinations') IS NULL,
 'the explicit deny removes the navigation destination too');
ROLLBACK TO veto;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'absence_grant','Revoke only the tested collective Absences rule')->>'revoked_at';

SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SELECT public.assert_case((public.p6_scoped_navigation(:'org')->'absence_destinations') IS NULL,
 'revocation removes the exact route');
ROLLBACK;

\ir admin-project-absence-signal-consumer-rollback.sql
\ir admin-project-absence-scope-rollback.sql
\ir admin-project-absence-signal-publication-rollback.sql
SELECT public.assert_case(NOT p6one_admin_access_delegation.supported('resources','READ','resources.absences')
 AND p6one_admin_access_delegation.supported('resources','READ','resources.staffing'),
 'rollback restores the exact rights catalogue and preserves Staffing');
\echo ADMIN_PROJECT_ABSENCE_SCOPE_PASS
