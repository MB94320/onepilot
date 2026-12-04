-- Run after admin-tenant-invitation-partial-admission.test.pg.sql in its isolated fixture.
\set ON_ERROR_STOP on
RESET ROLE;
CREATE TEMP TABLE term_before AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl
FROM pg_proc WHERE oid IN (
 'p6one_admin_invitation.operate(uuid,text,uuid,text,jsonb)'::regprocedure,
 'p6one_admin_invitation.receipt(public.admin_user_invitations)'::regprocedure,
 'p6one_admin_invitation.capability(uuid)'::regprocedure
);
\ir admin-tenant-invitation-membership-term.sql
\ir admin-tenant-invitation-partial-admission.sql

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.deny_share='no';
SELECT public.fixture_invite_denied('VALIDATION_ERROR','create_invitation',8,
 '{"email":"claim-26@example.test","role":"member","module_keys":["projects"],"ends_at":null}');
SELECT public.fixture_invite_denied('VALIDATION_ERROR','create_invitation',8,
 '{"email":"claim-26@example.test","role":"member","module_keys":["projects"],"ends_at":"2040-02-31T01:00:00Z"}');
SELECT public.fixture_invite_denied('VALIDATION_ERROR','create_invitation',8,
 '{"email":"claim-26@example.test","role":"member","module_keys":["projects"],"ends_at":"2000-01-01T10:00:00Z"}');
RESET ROLE;

UPDATE public.organization_members SET ends_at=statement_timestamp()+interval '10 minutes'
 WHERE organization_id=public.claim_fixture_org() AND user_id=public.claim_fixture_account(3);
SET ROLE authenticated;
SELECT public.fixture_invite_denied('ROLE_DENIED','create_invitation',8,jsonb_build_object(
 'email','claim-26@example.test','role','member','module_keys',ARRAY['projects'],
 'ends_at',to_char((statement_timestamp()+interval '20 minutes') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')));
RESET ROLE;
UPDATE public.organization_members SET ends_at=statement_timestamp()+interval '40 minutes'
 WHERE organization_id=public.claim_fixture_org() AND user_id=public.claim_fixture_account(3);
CREATE TEMP TABLE term_expected AS
 SELECT date_trunc('second',statement_timestamp())+interval '20 minutes' AS ends_at;
GRANT SELECT ON term_expected TO authenticated;

SET ROLE authenticated;
DO $prepare$
DECLARE v_receipt jsonb; v_term timestamptz;
BEGIN
 SELECT ends_at INTO STRICT v_term FROM term_expected;
 IF public.p6_admin_invitation_capability(public.claim_fixture_org())->>'supports_membership_expiry' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Missing live expiry capability'; END IF;
 v_receipt:=public.fixture_invite('create_invitation',8,jsonb_build_object(
   'email','claim-26@example.test','role','member','module_keys',ARRAY['projects'],
   'ends_at',to_char(v_term AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')));
 IF (v_receipt->>'ends_at')::timestamptz IS DISTINCT FROM v_term
    OR v_receipt IS DISTINCT FROM public.p6_admin_invitation_read(public.claim_fixture_org(),public.claim_fixture_invite(8))
    OR v_receipt->>'email_sent' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'Preparation receipt does not attest the exact membership end'; END IF;
END
$prepare$;
SELECT public.claim_fixture_prepare(8,26);
RESET ROLE;

DO $reservation$
BEGIN
 IF NOT EXISTS(SELECT FROM public.admin_user_invitations i
   JOIN p6one_admin_invite_claim.proofs p ON p.invitation_id=i.id CROSS JOIN term_expected t
   WHERE i.id=public.claim_fixture_invite(8) AND i.ends_at=t.ends_at
    AND i.expires_at=t.ends_at AND p.expires_at=t.ends_at AND p.partial_module_keys=ARRAY['projects'])
 THEN RAISE EXCEPTION 'The reservation or proof extends beyond the attached membership end'; END IF;
END
$reservation$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000026';
SELECT public.claim_fixture_verify(8,8)->>'state';
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.claim_fixture_activate(8)->>'state';
RESET ROLE;
DO $attached$
BEGIN
 IF NOT EXISTS(SELECT FROM public.organization_members m CROSS JOIN term_expected t
  WHERE m.organization_id=public.claim_fixture_org() AND m.user_id=public.claim_fixture_account(26)
   AND m.status='active' AND m.ends_at=t.ends_at AND m.starts_at<t.ends_at)
 OR NOT p6one_admin_invite_claim.module_excluded(public.claim_fixture_org(),public.claim_fixture_account(26),'finance')
 THEN RAISE EXCEPTION 'Activation did not atomically retain the date and ceiling'; END IF;
END
$attached$;

\ir admin-tenant-invitation-membership-term-rollback.sql
DO $preserved$
BEGIN
 IF EXISTS(SELECT FROM term_before old JOIN pg_proc installed USING(oid)
   WHERE pg_get_functiondef(installed.oid) IS DISTINCT FROM old.definition OR installed.proacl::text IS DISTINCT FROM old.acl)
 OR NOT EXISTS(SELECT FROM public.organization_members m CROSS JOIN term_expected t
  WHERE m.organization_id=public.claim_fixture_org() AND m.user_id=public.claim_fixture_account(26) AND m.ends_at=t.ends_at)
 THEN RAISE EXCEPTION 'Rollback altered the retained membership end or the previous command contract'; END IF;
END
$preserved$;
SELECT 'ADMIN_INVITATION_MEMBERSHIP_TERM_PASS' AS proof;
