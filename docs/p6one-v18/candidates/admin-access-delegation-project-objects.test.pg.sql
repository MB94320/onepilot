-- Run inside the existing Tiers fixture, before its rollback, after exact
-- object/control and independent Staffing have been installed.
RESET ROLE;
INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
 VALUES ('lot','Lot',true) ON CONFLICT DO NOTHING;
CREATE TABLE public.project_portfolios(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,code text NOT NULL,name text NOT NULL,
 status text NOT NULL,description text,owner_employee_id uuid
);
ALTER TABLE public.project_work_packages ADD COLUMN project_id uuid,ADD COLUMN code text,ADD COLUMN name text,
 ADD COLUMN status text,ADD COLUMN planned_amount numeric;
ALTER TABLE public.project_portfolios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_work_packages ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.project_work_packages,public.project_portfolios TO authenticated;
\ir admin-access-delegation-project-objects.sql

\set reviewed_portfolio '70000000-0000-4000-8000-000000000921'
\set other_portfolio '70000000-0000-4000-8000-000000000922'
\set reviewed_parent '70000000-0000-4000-8000-000000000923'
\set project_lot '70000000-0000-4000-8000-000000000924'
\set sibling_lot '70000000-0000-4000-8000-000000000925'
\set invalid_parent_lot '70000000-0000-4000-8000-000000000926'
\set foreign_parent '70000000-0000-4000-8000-000000000927'
INSERT INTO public.project_portfolios VALUES
 (:'reviewed_portfolio',:'org','PF-QA','Synthetic portfolio','active','Private note',NULL),
 (:'other_portfolio',:'org','PF-QA-2','Other portfolio','active',NULL,NULL);
INSERT INTO public.project_projects(id,organization_id,code,name,status) VALUES
 (:'reviewed_parent',:'org','PRJ-QA-PARENT','Synthetic parent','active'),
 (:'foreign_parent',:'outside','PRJ-QA-FOREIGN','Foreign parent','active');
INSERT INTO public.project_work_packages(id,organization_id,project_id,code,name,status,planned_amount) VALUES
 (:'project_lot',:'org',:'reviewed_parent','WP-001','Synthetic lot','planned',384),
 (:'sibling_lot',:'org',:'reviewed_parent','WP-002','Sibling lot','planned',512),
 (:'invalid_parent_lot',:'org',:'foreign_parent','WP-003','Invalid parent','planned',0);

SELECT public.assert_case(NOT has_function_privilege('anon','public.p6_project_object_summary(uuid,text,uuid)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_delivery.project_object_summary(uuid,text,uuid)','EXECUTE'),
 'the project identity projection is callable only by the authenticated application role');
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_admin_access_delegation_options_for_object(:'org',:'external',
 'portfolio',:'reviewed_portfolio')->'options' @> '[{"scope_key":"portfolio","permission_key":"READ"}]',
 'canonical offer provides exact Portfolio READ');
SELECT public.assert_case(NOT public.p6one_authorize(:'org','projects','WRITE','portfolio',:'reviewed_portfolio')
 AND NOT public.p6one_authorize(:'org','projects','APPROVE','portfolio',:'reviewed_portfolio')
 AND NOT public.p6one_authorize(:'org','projects','EXPORT','portfolio',:'reviewed_portfolio'),
 'new portfolio scope does not resolve unrelated workflow permissions for Founder');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','lot',:'invalid_parent_lot'),'42501');
SAVEPOINT future_parent_veto;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'external','projects','READ','project',:'reviewed_parent','deny',statement_timestamp()+interval '5 minutes');
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 (public.p6_admin_access_delegation_options_for_object(:'org',:'external','lot',:'project_lot')
  #>>'{options,0,max_ends_at}')::timestamptz<statement_timestamp()+interval '6 minutes',
 'the lot offer cannot outlive an already scheduled parent restriction');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''10 minutes'')',
 :'org','create',:'external','Reject past the parent veto','projects','READ','lot',:'project_lot'),'42501');
ROLLBACK TO future_parent_veto;
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult exact active portfolio',
 'projects','READ','portfolio',:'reviewed_portfolio',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS portfolio_grant \gset
SELECT public.p6_admin_access_delegation(:'org','create',:'external','Consult exact project lot',
 'projects','READ','lot',:'project_lot',p_ends_at=>statement_timestamp()+interval '10 minutes')->>'id' AS lot_grant \gset
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','lot',:'project_lot'),'42501');
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(public.p6_project_object_summary(:'org','portfolio',:'reviewed_portfolio')=
   jsonb_build_object('organizationId',:'org'::uuid,'id',:'reviewed_portfolio'::uuid,
   'scope','portfolio','code','PF-QA','name','Synthetic portfolio','status','active')
 AND public.p6_project_object_summary(:'org','lot',:'project_lot')=
   jsonb_build_object('organizationId',:'org'::uuid,'id',:'project_lot'::uuid,
   'scope','lot','code','WP-001','name','Synthetic lot','status','planned')
 AND NOT public.p6one_authorize(:'org','projects','READ','project',:'reviewed_parent')
 AND NOT public.p6one_authorize(:'org','finance','READ','lot',:'project_lot')
 AND NOT public.p6one_authorize(:'org','projects','WRITE','lot',:'project_lot')
 AND NOT EXISTS(SELECT FROM public.project_work_packages)
 AND NOT EXISTS(SELECT FROM public.project_portfolios),
 'exact metadata preserves parent, Finance, write and raw RLS boundaries');
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','lot',:'sibling_lot'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','portfolio',:'other_portfolio'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'outside','lot',:'project_lot'),'42501');
SAVEPOINT parent_denied;
RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'external','projects','READ','project',:'reviewed_parent','deny',statement_timestamp());
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','lot',:'project_lot'),'42501');
SELECT public.assert_case(public.p6_project_object_summary(:'org','portfolio',:'reviewed_portfolio') IS NOT NULL,
 'a Project veto follows its own lots without denying the portfolio metadata');
ROLLBACK TO parent_denied;
RESET ROLE;
UPDATE public.project_projects SET archived_at=statement_timestamp() WHERE id=:'reviewed_parent';
UPDATE public.project_portfolios SET status='inactive' WHERE id=:'reviewed_portfolio';
SET LOCAL ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','lot',:'project_lot'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','portfolio',:'reviewed_portfolio'),'42501');
SET LOCAL fixture.uid = :'founder';
SET LOCAL fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'lot_grant','Revoke only the exact lot rule')->>'revoked_at';
SELECT public.p6_admin_access_delegation(:'org','revoke',:'portfolio_grant','Revoke only the exact portfolio rule')->>'revoked_at';
RESET ROLE;
UPDATE public.project_projects SET archived_at=NULL WHERE id=:'reviewed_parent';
UPDATE public.project_portfolios SET status='active' WHERE id=:'reviewed_portfolio';
SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'external';
SET LOCAL fixture.session = :'external_session';
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','lot',:'project_lot'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_project_object_summary(%L,%L,%L)',
 :'org','portfolio',:'reviewed_portfolio'),'42501');
RESET ROLE;
COMMIT;
\ir admin-access-delegation-project-objects-rollback.sql
SELECT public.assert_case(
 to_regprocedure('public.p6_project_object_summary(uuid,text,uuid)') IS NULL
 AND (SELECT count(*) FROM public.canonical_audit_events WHERE organization_id=:'org'
  AND target_id IN (:'portfolio_grant',:'lot_grant') AND result='success')=4,
 'rollback preserves both assignment and revocation audit histories');
\echo ADMIN_ACCESS_DELEGATION_PROJECT_OBJECTS_PASS
