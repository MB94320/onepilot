-- Run after the Project APPROVE fixture and before its rollback.
RESET ROLE;
ALTER TABLE public.canonical_access_grants ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.platform_access_grants
 ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
INSERT INTO public.canonical_module_registry VALUES ('pilotage',true,'Pilotage',20) ON CONFLICT DO NOTHING;
INSERT INTO public.canonical_plan_entitlements VALUES ('40000000-0000-4000-8000-000000000001','module.pilotage',true);
INSERT INTO public.canonical_role_permissions VALUES ('tenant_admin','pilotage','READ'),('tenant_admin','pilotage','SHARE');
\ir pilotage-access-registry-self-service.sql
\ir admin-access-delegation-planning-object-offers.sql
\ir admin-access-delegation-pilotage-self-service.sql

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SELECT public.assert_case((public.p6_admin_access_delegation_options(:'org')->'options')
 @> '[{"module_key":"pilotage","permission_key":"READ","scope_key":"pilotage.access_sharing"}]'::jsonb,
 'the existing catalogue advertises the exact consultation scope');
SELECT public.assert_case(
 (public.p6_admin_access_delegation_options_for_object(:'org',:'external','pilotage.access_sharing',:'org')->'options'->0->>'max_ends_at')::timestamptz
 BETWEEN statement_timestamp()+interval '119 minutes' AND statement_timestamp()+interval '2 hours',
 'the existing object catalogue binds the exact external recipient and maximum expiry');
SELECT public.assert_throws(format(
 'SELECT public.p6_admin_access_delegation_options_for_object(%L,%L,%L,%L)',
 :'org',:'external','pilotage.access_sharing',:'outside'),'42501');
SELECT public.assert_throws(format(
 'SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''20 minutes'')',
 :'org','create',:'external','Reject neighboring tenant binding','pilotage','READ','pilotage.access_sharing',:'outside'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'external','Reject unbounded access-sharing delegation','pilotage','READ','pilotage.access_sharing',:'org'),'42501');
SELECT public.assert_throws(format('SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L)',
 :'org','create',:'external','Reject SHARE in the consultation scope','pilotage','SHARE','pilotage.access_sharing',:'org'),'22023');
SET fixture.aal='aal1';
SELECT public.assert_throws(format(
 'SELECT public.p6_admin_access_delegation(%L,%L,%L,%L,%L,%L,%L,%L,p_ends_at=>statement_timestamp()+interval ''20 minutes'')',
 :'org','create',:'external','Reject the issuance without AAL2','pilotage','READ','pilotage.access_sharing',:'org'),'42501');
SET fixture.aal='aal2';

SELECT public.p6_admin_access_delegation(:'org','create',:'external','Synthetic access and sharing consultation',
 'pilotage','READ','pilotage.access_sharing',:'org',p_ends_at=>statement_timestamp()+interval '20 minutes')->>'id' AS pilotage_grant \gset
SELECT public.assert_case(public.p6_admin_access_delegation_read(:'org',:'pilotage_grant')->>'scope_id'=:'org'
 AND public.p6_admin_access_delegation_managed(:'org',:'external')->'grant_ids' @> jsonb_build_array(:'pilotage_grant'::uuid),
 'the existing readback and managed list expose only a canonical grant bound to the tenant');
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','extend',:'pilotage_grant','Extend the synthetic personal scope',
 p_ends_at=>statement_timestamp()+interval '25 minutes')->>'scope_key'='pilotage.access_sharing',
 'the existing command extends only the audited rule');

SET fixture.uid = :'external';
SET fixture.session = '30000000-0000-4000-8000-000000000086';
SELECT public.assert_case(NOT public.p6one_authorize(:'org','pilotage','READ')
 AND NOT public.p6one_authorize(:'org','pilotage','SHARE')
 AND public.p6_pilotage_access_registry_self_service(:'org')#>>'{rules,0,id}'=:'pilotage_grant',
 'recipient sees their personal rule without parent Pilotage READ or SHARE');
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'outside'),'42501');
SET fixture.aal='aal1';
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
SET fixture.aal='aal2';

RESET ROLE;
UPDATE public.organization_members SET created_at=created_at+interval '1 second'
 WHERE organization_id=:'org' AND user_id=:'external';
SET ROLE authenticated;
SELECT public.assert_throws(format('SELECT public.p6_pilotage_access_registry_self_service(%L)',:'org'),'42501');
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_access_delegation(:'org','revoke',:'pilotage_grant','Revoke the synthetic consultation')->>'revoked_at' IS NOT NULL,
 'the existing command revokes the grant even after the beneficiary membership changes');
RESET ROLE;
\ir admin-access-delegation-pilotage-self-service-rollback.sql
\ir admin-access-delegation-planning-object-offers-rollback.sql
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events WHERE target_id=:'pilotage_grant')=3
 AND EXISTS (SELECT FROM public.canonical_access_grants WHERE id=:'pilotage_grant' AND revoked_at IS NOT NULL)
 AND NOT EXISTS (SELECT FROM public.platform_access_grants WHERE module_key='pilotage'),
 'rollback preserves canonical receipts and leaves the legacy grant table intact');
\ir pilotage-access-registry-self-service-rollback.sql
\echo ADMIN_ACCESS_DELEGATION_PILOTAGE_SELF_SERVICE_ISOLATED_PASS
