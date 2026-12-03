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
   '{"required_modules":["profile","projects"],"selected_modules":["profile"],"missing_modules":["projects"],"complete":false}'::jsonb
  OR v_full->>'state'<>'unprepared'
  OR v_full->'profile' IS DISTINCT FROM
   '{"required_modules":["profile","projects"],"selected_modules":["profile","projects"],"missing_modules":[],"complete":true}'::jsonb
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

TRUNCATE pg_temp.test_tokens;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.claim_fixture_prepare(5,23);
SET fixture.actor='20000000-0000-4000-8000-000000000023';
SELECT public.claim_fixture_verify(5,5)->>'state' AS verified;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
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
