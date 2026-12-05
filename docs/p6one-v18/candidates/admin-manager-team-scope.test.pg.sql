-- Exercise the exact hosted object functions with the reviewed GED patch in place.
RESET ROLE;
ALTER TABLE public.hr_employees ADD COLUMN IF NOT EXISTS manager_employee_id uuid;
\ir admin-manager-team-scope.sql
BEGIN;
\set team_manager '71000000-0000-4000-8000-000000000910'
\set report '71000000-0000-4000-8000-000000000911'
\set foreign_report '71000000-0000-4000-8000-000000000912'
INSERT INTO public.hr_employees(id,organization_id,first_name,last_name,is_active,manager_employee_id) VALUES
 (:'team_manager',:'org','Équipe','Manager synthétique',true,NULL),
 (:'report',:'org','Équipe','Subordonné synthétique',true,:'team_manager'),
 (:'foreign_report',:'outside','Équipe','Étranger synthétique',true,NULL);

SELECT public.assert_case(
 p6one_verified_tenant_admin.demo_scope_belongs(:'org','resources','team',:'team_manager')
 AND NOT p6one_verified_tenant_admin.demo_scope_belongs(:'outside','resources','team',:'team_manager')
 AND NOT p6one_verified_tenant_admin.demo_scope_belongs(:'org','resources','team',:'report')
 AND NOT p6one_verified_tenant_admin.demo_scope_belongs(:'org','projects','team',:'team_manager'),
 'manager team resolves only current same-tenant direct reports in Resources');

SET LOCAL fixture.uid=:'founder';
SET LOCAL fixture.aal='aal2';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6one_authorize(:'org','resources','READ','team',:'team_manager')
 AND NOT public.p6one_authorize(:'org','resources','WRITE','team',:'team_manager')
 AND NOT public.p6one_authorize(:'org','resources','SHARE','team',:'team_manager')
 AND NOT public.p6one_authorize(:'outside','resources','READ','team',:'team_manager')
 AND NOT p6one_admin_access_delegation.supported('resources','READ','team'),
 'common authorization resolves the exact Founder team without opening an unconsumed grant');

UPDATE public.hr_employees SET is_active=false WHERE id=:'report';
SELECT public.assert_case(NOT p6one_verified_tenant_admin.demo_scope_belongs(:'org','resources','team',:'team_manager'),
 'a current manager with no active report has no team scope');
UPDATE public.hr_employees SET is_active=true WHERE id=:'report';
UPDATE public.hr_employees SET is_active=false WHERE id=:'team_manager';
SELECT public.assert_case(NOT p6one_admin_access_delegation.business_object_exists(:'org','active_manager_team',:'team_manager'),
 'an inactive manager has no team scope');
ROLLBACK;
\ir admin-manager-team-scope-rollback.sql
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='team')
 AND md5((SELECT prosrc FROM pg_proc WHERE oid='p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)'::regprocedure))='8ecd43a1bea352ec7d45c18ad77b090c',
 'rollback restores the exact GED-compatible object resolver and scope registry');
\echo ADM_MANAGER_TEAM_SCOPE_PASS
