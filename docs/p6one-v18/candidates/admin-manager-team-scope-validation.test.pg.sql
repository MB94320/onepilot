RESET ROLE;
ALTER TABLE public.hr_employees ADD COLUMN IF NOT EXISTS manager_employee_id uuid;
ALTER TABLE public.hr_employees ADD COLUMN IF NOT EXISTS user_id uuid;
\ir admin-manager-team-scope.sql
\ir admin-manager-team-scope-validation.sql

BEGIN;
\set team_manager '71000000-0000-4000-8000-000000000910'
\set team_report '71000000-0000-4000-8000-000000000911'
INSERT INTO public.hr_employees(id,organization_id,first_name,last_name,is_active,user_id,manager_employee_id) VALUES
 (:'team_manager',:'org','Équipe','Manager synthétique',true,:'writer',NULL),
 (:'team_report',:'org','Équipe','Subordonné synthétique',true,:'external',:'team_manager');

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SELECT public.assert_case(
 public.p6_admin_access_delegation_options_for_object(:'org',:'writer','team',NULL)
   =jsonb_build_object('organization_id',:'org'::uuid,'user_id',:'writer'::uuid,'scope_key','team','validated',true),
 'the selected recipient’s manager team is verified without returning any employee identifiers');
SELECT public.assert_case(
 public.p6_admin_access_delegation_options_for_object(:'org',:'external','team',NULL)->'validated'='false'::jsonb,
 'a selected recipient without a manager team yields no verification');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','team',:'team_manager'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,NULL)',
 :'outside',:'writer','team'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''10 minutes'')',
 :'org','create',:'writer','A check cannot issue a grant','resources','READ','team',:'team_manager'),'22023');

SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,NULL)',
 :'org',:'writer','team'),'42501');
SET LOCAL fixture.aal='aal2';
RESET ROLE;
UPDATE public.hr_employees SET is_active=false WHERE id=:'team_report';
SET LOCAL ROLE authenticated;
SELECT public.assert_case(
 public.p6_admin_access_delegation_options_for_object(:'org',:'writer','team',NULL)->'validated'='false'::jsonb,
 'verification stops as soon as the manager has no active reports');
ROLLBACK;

\ir admin-manager-team-scope-validation-rollback.sql
\ir admin-manager-team-scope-rollback.sql
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='team')
 AND md5((SELECT prosrc FROM pg_proc WHERE oid='p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)'::regprocedure))='b3a2d7f5c0cc258e97496f330260416f',
 'rollback restores the exact active Absences options source');
\echo ADM_MANAGER_TEAM_SCOPE_VALIDATION_PASS
