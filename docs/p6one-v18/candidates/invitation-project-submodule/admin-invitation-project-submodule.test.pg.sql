RESET ROLE;
CREATE TEMP TABLE local_fixture_original_functions AS
 SELECT pg_get_functiondef(to_regprocedure(v.signature)) ddl
 FROM (VALUES
  ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)'),
  ('p6one_admin_access_delegation.project_submodule_contracts()'),
  ('p6one_admin_access_delegation.project_submodule_membership(uuid,uuid,uuid,text,text,uuid)'),
  ('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)'),
  ('p6one_admin_invite_claim.module_excluded(uuid,uuid,text)'),
  ('public.p6one_authorization_decision(uuid,text,text,text,uuid)'),
  ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'),
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamp with time zone,timestamp with time zone)')
 ) v(signature);
\ir admin-invitation-project-submodule-exact-predecessors.fixture.sql
\ir admin-invitation-project-submodule.sql
BEGIN;
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_hr_named_read ON public.hr_employees FOR SELECT TO authenticated USING (
  (SELECT auth.uid()) IS NOT NULL
  AND current_organization_role(organization_id)=ANY(ARRAY['tenant_owner','tenant_admin','manager','member'])
  AND public.p6one_authorize(organization_id,'resources','READ')
  AND (user_id=(SELECT auth.uid()) OR (
    current_organization_role(organization_id)='tenant_admin'
    AND public.p6one_authorize(organization_id,'resources','ADMIN')
    AND public.p6one_authorize(organization_id,'resources','READ','reporting',organization_id)
  ))
);
GRANT SELECT ON public.hr_employees TO authenticated;
INSERT INTO public.hr_employees(id,organization_id,first_name,last_name,is_active,user_id)
 VALUES('70000000-0000-4000-8000-000000000933',:'org','Synthetic','Project worker',true,:'writer');
INSERT INTO p6one_admin_invite_claim.membership_module_ceilings VALUES (:'org',:'writer',ARRAY['projects']);
INSERT INTO p6one_project_capacity_private.project_absence_publications(organization_id,period_month,outcomes)
 VALUES(:'org',:'report_month',jsonb_build_object(:'absence_project','observed'));
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Independent project prerequisite',
 'projects','READ','project',:'absence_project',p_ends_at=>statement_timestamp()+interval '30 minutes')->>'id' AS exact_project_read \gset
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'writer','resources.absences',:'absence_project')->'options'
 @> '[{"scope_key":"resources.absences","module_key":"resources","permission_key":"READ"}]'::jsonb,
 'An independently authorized project offers exact READ Absences despite the parent admission ceiling');
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Published exact consultation',
 'resources','READ','resources.absences',:'absence_project',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS exact_absences \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'writer','Exact Staffing consultation',
 'resources','READ','resources.staffing',:'absence_project',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS exact_staffing \gset
SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_case(
 public.p6one_authorize(:'org','resources','READ','resources.absences',:'absence_project')
 AND public.p6one_authorize(:'org','resources','READ','resources.staffing',:'absence_project')
 AND public.p6one_project_absence_signal(:'org',:'absence_project',:'report_month')
   =jsonb_build_object('projectId',:'absence_project'::uuid,'periodMonth',:'report_month'::date,'status','observed')
 AND public.p6_scoped_navigation(:'org')->'absence_destinations' @>
   jsonb_build_array(jsonb_build_object('scope','resources.absences','project_id',:'absence_project'))
 AND public.p6one_authorization_decision(:'org','resources','READ','tenant',NULL)->>'source'='invitation_module_ceiling'
 AND NOT public.p6one_authorize(:'org','resources','READ','project',:'absence_project')
 AND NOT public.p6one_authorize(:'org','resources','READ','resources.collaborator',:'absence_project')
 AND NOT public.p6one_authorize(:'org','finance','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','resources','WRITE','resources.absences',:'absence_project')
 AND NOT public.p6one_authorize(:'org','resources','SHARE','resources.absences',:'absence_project'),
 'The same AAL2 member reads both intended submodules without parent RH, nominative objects, adjacent modules or mutations');
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.hr_employees WHERE id='70000000-0000-4000-8000-000000000933'),
 'The hosted personnel SELECT policy stays closed even for own nominal data when only the scoped RH grant is held');
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'sibling_project',:'report_month'),'42501');
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'outside',:'absence_project',:'report_month'),'42501');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SET LOCAL fixture.aal='aal2';
SAVEPOINT veto;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'writer','resources','READ','tenant',:'org','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SELECT public.assert_case(NOT public.p6one_authorize(:'org','resources','READ','resources.staffing',:'absence_project'),'The tenant deny still wins against exact Staffing');
ROLLBACK TO veto;
SAVEPOINT licence;
RESET ROLE;
UPDATE public.platform_subscriptions SET status='expired' WHERE organization_id=:'org' AND is_current;
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SELECT public.assert_case(NOT public.p6one_authorize(:'org','resources','READ','resources.staffing',:'absence_project'),'Expiry leaves both independently scoped decisions closed');
ROLLBACK TO licence;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','suspend',:'exact_absences','Suspend only the exact report rule');
SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','reactivate',:'exact_absences','Restore the same audited report rule');
SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_case(public.p6one_project_absence_signal(:'org',:'absence_project',:'report_month')->>'status'='observed',
 'Reactivation restores only the authorized collective report');
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'exact_absences','Remove only the exact report rule');
SET LOCAL fixture.uid=:'writer';
SET LOCAL fixture.session=:'writer_session';
SELECT public.assert_throws(format('SELECT public.p6one_project_absence_signal(%L,%L,%L)',:'org',:'absence_project',:'report_month'),'42501');
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','project',:'absence_project')
 AND public.p6one_authorize(:'org','resources','READ','resources.staffing',:'absence_project'),
 'Revocation preserves both the underlying project right and the independent Staffing grant');
RESET ROLE;
SELECT public.assert_case(
 (SELECT module_keys FROM p6one_admin_invite_claim.membership_module_ceilings WHERE organization_id=:'org' AND user_id=:'writer')=ARRAY['projects']
 AND NOT has_function_privilege('authenticated','p6one_admin_access_delegation.invitation_project_submodule(uuid,uuid,text,text,text,uuid)','EXECUTE'),
 'Neither the invitation ceiling nor internal helper ACL is opened by the lifecycle');
ROLLBACK;
\ir admin-invitation-project-submodule-rollback.sql

DO $baseline$
DECLARE statement text;
BEGIN
 FOR statement IN SELECT ddl FROM local_fixture_original_functions LOOP
  EXECUTE statement;
 END LOOP;
END $baseline$;
DROP TABLE local_fixture_original_functions;
\echo ADMIN_INVITATION_PROJECT_SUBMODULE_PASS