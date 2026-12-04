\set ON_ERROR_STOP on
\ir admin-access-delegation.test.pg.sql

-- Exercise the membership shape written by invitation activation against the
-- canonical resolver used by data policies. Nothing in this probe is installed.
\set recipient '20000000-0000-4000-8000-000000000033'
\set plan '40000000-0000-4000-8000-000000000001'
BEGIN;
INSERT INTO auth.users(id) VALUES (:'recipient');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at,ends_at)
 VALUES (:'org',:'recipient','member','active',statement_timestamp(),NULL);
INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,is_current,status)
 VALUES (:'outside',:'plan',true,'active');

SET LOCAL ROLE authenticated;
SET LOCAL fixture.uid = :'recipient';
SET LOCAL fixture.aal = 'aal2';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','tenant',NULL)
 AND public.p6one_authorize(:'org','finance','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'outside','projects','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'outside','finance','READ','tenant',NULL),
 'member grants Finance broad read even if the invitation would have selected only Projects');

RESET ROLE;
-- A catalogue-level tenant deny on existing Finance actions is not a closed
-- membership ceiling. It does not prevent an independently delegated scope.
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'recipient','finance','READ','tenant',NULL,'deny',statement_timestamp()),
        (:'org',:'recipient','finance','READ','project',:'project','allow',statement_timestamp());

SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorize(:'org','projects','READ','tenant',NULL)
 AND NOT public.p6one_authorize(:'org','finance','READ','tenant',NULL)
 AND public.p6one_authorize(:'org','finance','READ','project',:'project')
 AND EXISTS(SELECT FROM public.fixture_finance_event WHERE id=31)
 AND NOT public.p6one_authorize(:'outside','finance','READ','project',:'cross_project'),
 'tenant denial leaves object-scoped Finance grant effective in the data policy');

RESET ROLE;
-- A later plan entitlement is a separate operation and must not silently
-- expand an already accepted initial profile.
INSERT INTO public.canonical_role_permissions VALUES ('member','documents','READ');
INSERT INTO public.canonical_plan_entitlements VALUES (:'plan','module.documents',true);
SET LOCAL ROLE authenticated;
SELECT public.assert_case(public.p6one_authorize(:'org','documents','READ','tenant',NULL),
 'new plan entitlement expands a member without a stored initial module ceiling');

RESET ROLE;
ROLLBACK;
SELECT public.assert_case(NOT EXISTS(SELECT FROM auth.users WHERE id=:'recipient')
 AND NOT EXISTS(SELECT FROM public.organization_members WHERE user_id=:'recipient')
 AND NOT EXISTS(SELECT FROM public.canonical_access_grants WHERE user_id=:'recipient'),
 'rollback leaves no invitation probe identity, membership or rule');
\echo ADMIN_INVITATION_PARTIAL_BOUNDARY_REPRODUCED
