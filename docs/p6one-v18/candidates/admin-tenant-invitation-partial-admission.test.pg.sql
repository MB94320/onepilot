\set ON_ERROR_STOP on
\ir admin-tenant-invitation-claim-profile.test.pg.sql
\ir admin-tenant-invitation-claim-profile.sql
\ir admin-tenant-invitation-module-ceiling.sql
-- The isolated harness exports both fingerprinted bodies from the chained veto tests.
\ir partial-exact-guards.fixture.sql
\ir invitation-legacy-recalculation.fixture.sql
\ir admin-tenant-invitation-legacy-module-veto.sql

INSERT INTO public.canonical_role_permissions VALUES ('member','finance','READ');
UPDATE public.canonical_plan_entitlements SET enabled=true WHERE entitlement_key='module.finance';
UPDATE public.admin_user_invitations SET module_keys=ARRAY['projects'] WHERE id=public.claim_fixture_invite(4);
\ir admin-tenant-invitation-partial-admission.sql

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.deny_share='yes';
SELECT public.claim_fixture_expect('ROLE_DENIED','prepare',4,22);
SET fixture.deny_share='no';
SET fixture.aal='aal1';
SELECT public.claim_fixture_expect('MFA_REQUIRED','prepare',4,22);
SET fixture.aal='aal2';
DO $preview$
DECLARE v_status jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
BEGIN
 IF v_status->>'state' IS DISTINCT FROM 'unprepared'
 OR v_status->'profile'->>'compatibility' IS DISTINCT FROM 'partial_ceiling'
 OR v_status->'profile'->'selected_modules' IS DISTINCT FROM '["projects"]'::jsonb
 OR v_status?'token' THEN RAISE EXCEPTION 'Missing eligible bounded preview'; END IF;
END
$preview$;
SELECT public.claim_fixture_prepare(4,22);
RESET ROLE;

DO $proof$
BEGIN
 IF NOT EXISTS (SELECT FROM p6one_admin_invite_claim.proofs WHERE invitation_id=public.claim_fixture_invite(4)
   AND partial_module_keys=ARRAY['projects'] AND verified_at IS NULL AND activated_at IS NULL)
 OR EXISTS(SELECT FROM public.organization_members WHERE organization_id=public.claim_fixture_org() AND user_id=public.claim_fixture_account(22))
 THEN RAISE EXCEPTION 'Preparation granted access or did not freeze the selected modules'; END IF;
END
$proof$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000022';
SET fixture.aal='aal1';
SELECT public.claim_fixture_expect('MFA_REQUIRED','verify',4,4);
SET fixture.aal='aal2';
DO $wrong_tenant$
BEGIN
 PERFORM public.p6_admin_invitation_claim_verify('10000000-0000-4000-8000-000000000002',public.claim_fixture_invite(4),
  (SELECT token FROM pg_temp.test_tokens WHERE id=4));
 RAISE EXCEPTION 'Wrong tenant accepted proof';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'INVITATION_PROOF_DENIED' THEN RAISE; END IF;
END
$wrong_tenant$;
RESET ROLE;

UPDATE public.admin_user_invitations SET module_keys=ARRAY['finance','profile','projects'] WHERE id=public.claim_fixture_invite(4);
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
DO $changed$
DECLARE v_status jsonb:=public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(4));
BEGIN
 IF v_status->>'state' IS DISTINCT FROM 'unsupported'
 OR v_status->'profile'->>'compatibility' IS DISTINCT FROM 'selection_changed'
 THEN RAISE EXCEPTION 'A prepared partial code became a full profile'; END IF;
END
$changed$;
RESET ROLE;
UPDATE public.admin_user_invitations SET module_keys=ARRAY['profile'] WHERE id=public.claim_fixture_invite(4);
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000022';
SELECT public.claim_fixture_expect('INVITATION_PARTIAL_PROFILE_UNSUPPORTED','verify',4,4);
RESET ROLE;
UPDATE public.admin_user_invitations SET module_keys=ARRAY['projects'] WHERE id=public.claim_fixture_invite(4);
SET ROLE authenticated;
DO $verify$
BEGIN
 IF public.claim_fixture_verify(4,4)->>'state' IS DISTINCT FROM 'verified'
 THEN RAISE EXCEPTION 'Verification failed'; END IF;
END
$verify$;
RESET ROLE;

CREATE TEMP TABLE partial_seats_before AS
 SELECT * FROM public.canonical_tenant_seats WHERE organization_id=public.claim_fixture_org();
UPDATE public.platform_subscriptions SET ends_at=statement_timestamp()-interval '1 second'
 WHERE organization_id=public.claim_fixture_org() AND is_current;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.claim_fixture_expect('ENTITLEMENT_DENIED','activate',4,0);
RESET ROLE;
UPDATE public.platform_subscriptions SET ends_at=NULL WHERE organization_id=public.claim_fixture_org() AND is_current;
SET ROLE authenticated;
SET fixture.aal='aal1';
SELECT public.claim_fixture_expect('MFA_REQUIRED','activate',4,0);
SET fixture.aal='aal2';
SET fixture.deny_share='yes';
SELECT public.claim_fixture_expect('ROLE_DENIED','activate',4,0);
SET fixture.deny_share='no';
SET fixture.claim_limit='1';
SELECT public.claim_fixture_expect('SEAT_LIMIT_EXCEEDED','activate',4,0);
SET fixture.claim_limit='50';
RESET ROLE;

-- A bind failure occurs after the invitation, membership and proof writes.
-- The public command must unwind all of them and leave the verified code usable.
CREATE FUNCTION p6one_admin_invite_claim.fixture_reject_bind() RETURNS trigger LANGUAGE plpgsql AS $fail$
BEGIN
 RAISE EXCEPTION 'FIXTURE_BIND_FAILED' USING ERRCODE='22023';
END
$fail$;
CREATE TRIGGER fixture_reject_bind BEFORE INSERT ON p6one_admin_invite_claim.membership_module_ceilings
 FOR EACH ROW EXECUTE FUNCTION p6one_admin_invite_claim.fixture_reject_bind();
SET ROLE authenticated;
SELECT public.claim_fixture_expect('FIXTURE_BIND_FAILED','activate',4,0);
RESET ROLE;
DROP TRIGGER fixture_reject_bind ON p6one_admin_invite_claim.membership_module_ceilings;
DROP FUNCTION p6one_admin_invite_claim.fixture_reject_bind();

DO $unchanged$
BEGIN
 IF EXISTS(SELECT FROM public.organization_members WHERE user_id=public.claim_fixture_account(22))
 OR EXISTS(SELECT FROM p6one_admin_invite_claim.membership_module_ceilings)
 OR NOT EXISTS(SELECT FROM p6one_admin_invite_claim.proofs WHERE invitation_id=public.claim_fixture_invite(4)
    AND verified_at IS NOT NULL AND activated_at IS NULL)
 OR NOT EXISTS(SELECT FROM public.admin_user_invitations WHERE id=public.claim_fixture_invite(4) AND status='pending')
 OR NOT EXISTS(SELECT FROM public.canonical_tenant_seats s JOIN partial_seats_before b USING(organization_id)
     WHERE s.seats_used=b.seats_used AND s.seats_reserved=b.seats_reserved)
 OR EXISTS(SELECT FROM public.canonical_audit_events WHERE target_id=public.claim_fixture_invite(4)
     AND action_key='admin.invitation_claim.activate')
 THEN RAISE EXCEPTION 'A refused activation changed business state'; END IF;
END
$unchanged$;

SET ROLE authenticated;
DO $activate$
BEGIN
 IF public.claim_fixture_activate(4)->>'state' IS DISTINCT FROM 'activated'
 THEN RAISE EXCEPTION 'Activation failed'; END IF;
END
$activate$;
RESET ROLE;
DO $atomic$
BEGIN
 IF NOT EXISTS(SELECT FROM p6one_admin_invite_claim.proofs p
   JOIN p6one_admin_invite_claim.membership_module_ceilings c USING (organization_id,user_id,invitation_id)
   JOIN public.organization_members m USING (organization_id,user_id)
   JOIN public.admin_user_invitations i ON i.id=p.invitation_id AND i.organization_id=p.organization_id
   WHERE p.invitation_id=public.claim_fixture_invite(4) AND p.activated_at=i.accepted_at AND i.status='accepted'
     AND m.status='active' AND m.role='member' AND p.partial_module_keys=c.module_keys AND c.module_keys=ARRAY['projects'])
 OR NOT EXISTS(SELECT FROM public.canonical_tenant_seats s JOIN partial_seats_before b USING(organization_id)
    WHERE s.seats_used=b.seats_used+1 AND s.seats_reserved=b.seats_reserved-1)
 OR p6one_admin_invite_claim.module_excluded(public.claim_fixture_org(),public.claim_fixture_account(22),'projects')
 OR NOT p6one_admin_invite_claim.module_excluded(public.claim_fixture_org(),public.claim_fixture_account(22),'finance')
 OR EXISTS(SELECT FROM public.organization_members WHERE user_id=public.claim_fixture_account(22)
   AND organization_id<>public.claim_fixture_org())
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=public.claim_fixture_invite(4)
   AND action_key IN ('admin.invitation_claim.prepare','admin.invitation_claim.verify','admin.invitation_claim.activate'))<>3
 THEN RAISE EXCEPTION 'Atomic activation evidence is inconsistent'; END IF;
END
$atomic$;
\ir admin-tenant-invitation-partial-admission-rollback.sql
DO $preserved$
BEGIN
 IF NOT p6one_admin_invite_claim.module_excluded(public.claim_fixture_org(),public.claim_fixture_account(22),'finance')
 OR NOT EXISTS(SELECT FROM public.organization_members WHERE user_id=public.claim_fixture_account(22)
  AND organization_id=public.claim_fixture_org() AND status='active')
 THEN RAISE EXCEPTION 'Rollback widened the recorded membership'; END IF;
END
$preserved$;
SELECT 'ADMIN_INVITATION_PARTIAL_ADMISSION_PASS' AS proof;
