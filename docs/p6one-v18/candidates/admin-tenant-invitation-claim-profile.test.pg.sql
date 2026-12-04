\set ON_ERROR_STOP on
\ir admin-tenant-invitation-claim.test.pg.sql
-- The base fixture tests that its rollback retains synthetic proofs. Reinstall on the same isolated test schema.
DROP SCHEMA p6one_admin_invite_claim CASCADE;
\ir admin-tenant-invitation-claim.sql

CREATE TEMP TABLE fixture_profile_before AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl
FROM pg_proc WHERE oid IN (
 'p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean)'::regprocedure,
 'p6one_admin_invite_claim.read_status(uuid,uuid)'::regprocedure
);
CREATE TEMP TABLE fixture_profile_counts AS
SELECT (SELECT count(*) FROM public.organization_members) members,(SELECT count(*) FROM public.canonical_audit_events) audit;

\ir admin-tenant-invitation-claim-profile.sql

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.deny_share='no';
DO $status$
DECLARE
 v_partial jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
 v_full jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(6));
BEGIN
 IF v_partial->>'state'<>'unsupported'
  OR v_partial->'profile' IS DISTINCT FROM
   '{"required_modules":["profile","projects"],"selected_modules":["profile"],"missing_modules":["projects"],"outside_modules":[],"complete":false,"compatibility":"selection_mismatch"}'::jsonb
  OR v_full->>'state'<>'unprepared'
  OR v_full->'profile' IS DISTINCT FROM
   '{"required_modules":["profile","projects"],"selected_modules":["profile","projects"],"missing_modules":[],"outside_modules":[],"complete":true,"compatibility":"complete"}'::jsonb
  OR v_partial?'token' OR v_full?'token'
 THEN RAISE EXCEPTION 'Profile preview differs from canonical module scope'; END IF;
END
$status$;
SELECT public.claim_fixture_expect('INVITATION_PARTIAL_PROFILE_UNSUPPORTED','prepare',4,22);
SET fixture.aal='aal1';
DO $aal$
BEGIN
 PERFORM public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
 RAISE EXCEPTION 'AAL1 received a profile preview';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
END
$aal$;
SET fixture.aal='aal2';
SET fixture.actor='20000000-0000-4000-8000-000000000001';
DO $issuer$
BEGIN
 PERFORM public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
 RAISE EXCEPTION 'Another administrator received a profile preview';
EXCEPTION WHEN no_data_found THEN
 IF SQLERRM<>'NOT_FOUND' THEN RAISE; END IF;
END
$issuer$;
RESET ROLE;

-- Keep the existing mutation guard intact and use real status/RPC calls on a narrowed fixture.
DO $guard$
BEGIN
 IF EXISTS (SELECT FROM fixture_profile_before old JOIN pg_proc installed USING(oid)
  WHERE installed.proname='check_profile' AND
  (pg_get_functiondef(installed.oid) IS DISTINCT FROM old.definition OR installed.proacl::text IS DISTINCT FROM old.acl))
 THEN RAISE EXCEPTION 'The read-only candidate changed mutation authorization'; END IF;
END
$guard$;

BEGIN;
INSERT INTO public.canonical_role_permissions VALUES ('member','finance','READ');
UPDATE public.canonical_plan_entitlements SET enabled=true WHERE entitlement_key='module.finance';
UPDATE public.admin_user_invitations SET module_keys=ARRAY['projects'] WHERE id=public.claim_fixture_invite(4);
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.actor','20000000-0000-4000-8000-000000000003',true);
DO $projects_only$
DECLARE
 v_profile jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
BEGIN
 IF v_profile->>'state'<>'unsupported'
 OR v_profile->'profile' IS DISTINCT FROM
  '{"required_modules":["finance","profile","projects"],"selected_modules":["projects"],"missing_modules":["finance","profile"],"outside_modules":[],"complete":false,"compatibility":"selection_mismatch"}'::jsonb
 OR v_profile?'token' THEN RAISE EXCEPTION 'Projects-only profile preview was overstated'; END IF;

 BEGIN
  PERFORM public.p6_admin_invitation_claim_status('10000000-0000-4000-8000-000000000002',public.claim_fixture_invite(4));
  RAISE EXCEPTION 'Unrelated tenant received the Projects-only preview';
 EXCEPTION WHEN insufficient_privilege OR no_data_found THEN
  IF SQLERRM NOT IN ('ROLE_DENIED','TENANT_DENIED','ENTITLEMENT_DENIED','NOT_FOUND') THEN RAISE; END IF;
 END;
END
$projects_only$;
SELECT public.claim_fixture_expect('INVITATION_PARTIAL_PROFILE_UNSUPPORTED','prepare',4,22);

RESET ROLE;
UPDATE public.admin_user_invitations SET module_keys=ARRAY['finance','obsolete','profile','projects']
 WHERE id=public.claim_fixture_invite(4);
SET LOCAL ROLE authenticated;
DO $outside$
DECLARE v_status jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
BEGIN
 IF v_status->'profile'->'outside_modules' IS DISTINCT FROM '["obsolete"]'::jsonb
 OR v_status->'profile'->>'compatibility' IS DISTINCT FROM 'selection_mismatch'
 OR v_status->>'state' IS DISTINCT FROM 'unsupported'
 THEN RAISE EXCEPTION 'Preview did not expose a selection outside the eligible profile'; END IF;
END
$outside$;
RESET ROLE;

UPDATE public.platform_subscriptions SET ends_at=statement_timestamp()-interval '1 second'
 WHERE organization_id=public.claim_fixture_org();
SET LOCAL ROLE authenticated;
DO $expired$
DECLARE v_status jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
BEGIN
 IF v_status->'profile'->>'compatibility' IS DISTINCT FROM 'licence_unavailable'
 OR v_status->>'state' IS DISTINCT FROM 'unsupported'
 OR v_status?'token' THEN RAISE EXCEPTION 'Expired licence still presents an actionable invite'; END IF;
END
$expired$;
RESET ROLE;
ROLLBACK;

TRUNCATE pg_temp.test_tokens;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.claim_fixture_prepare(5,23);
SET fixture.actor='20000000-0000-4000-8000-000000000023';
SELECT public.claim_fixture_verify(5,5)->>'state' AS verified;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
RESET ROLE;
BEGIN;
INSERT INTO public.platform_plan_versions VALUES
 ('50000000-0000-4000-8000-000000000002',now()-interval '1 day',NULL,50);
INSERT INTO public.canonical_plan_entitlements
 SELECT '50000000-0000-4000-8000-000000000002',entitlement_key,enabled FROM public.canonical_plan_entitlements
 WHERE plan_version_id='50000000-0000-4000-8000-000000000001';
UPDATE public.platform_subscriptions SET plan_version_id='50000000-0000-4000-8000-000000000002'
 WHERE organization_id=public.claim_fixture_org() AND is_current;
SET LOCAL ROLE authenticated;
DO $changed$
DECLARE v_status jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(5));
BEGIN
 IF v_status->'profile'->>'compatibility' IS DISTINCT FROM 'plan_changed'
 OR v_status->>'state' IS DISTINCT FROM 'unsupported'
 OR v_status?'token' THEN RAISE EXCEPTION 'Changed plan still presents an actionable invite'; END IF;
END
$changed$;
SELECT public.claim_fixture_expect('ENTITLEMENT_DENIED','activate',5,0);
RESET ROLE;
ROLLBACK;
SET ROLE authenticated;
SELECT public.claim_fixture_activate(5)->>'state' AS activated;
RESET ROLE;

\ir admin-tenant-invitation-claim-profile-rollback.sql
DO $rollback$
BEGIN
 IF EXISTS(SELECT FROM fixture_profile_before old JOIN pg_proc restored USING(oid)
  WHERE pg_get_functiondef(restored.oid) IS DISTINCT FROM old.definition OR restored.proacl::text IS DISTINCT FROM old.acl)
 OR to_regprocedure('p6one_admin_invite_claim.member_profile(uuid,text[])') IS NOT NULL
 OR (SELECT members+1 FROM fixture_profile_counts)<>(SELECT count(*) FROM public.organization_members)
 OR (SELECT audit+3 FROM fixture_profile_counts)<>(SELECT count(*) FROM public.canonical_audit_events)
 OR 1<>(SELECT count(*) FROM p6one_admin_invite_claim.proofs WHERE activated_at IS NOT NULL AND invitation_id=public.claim_fixture_invite(5))
 THEN RAISE EXCEPTION 'Profile preflight or rollback altered protected state'; END IF;
END
$rollback$;
SELECT 'ADMIN_INVITATION_CLAIM_PROFILE_PASS' AS proof;
