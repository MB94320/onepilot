\set ON_ERROR_STOP on
\ir admin-tenant-invitation-commands.test.pg.sql

ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz;
ALTER TABLE auth.users ADD COLUMN deleted_at timestamptz;
ALTER TABLE auth.users ADD COLUMN banned_until timestamptz;
ALTER TABLE public.admin_user_invitations ADD COLUMN starts_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.admin_user_invitations ADD COLUMN ends_at timestamptz;
ALTER TABLE public.admin_user_invitations ADD COLUMN entitlement_keys text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE public.admin_user_invitations ADD COLUMN scope_keys text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE public.organization_members ADD FOREIGN KEY (organization_id) REFERENCES public.organizations(id) NOT VALID;
ALTER TABLE public.organization_members ADD FOREIGN KEY (user_id) REFERENCES auth.users(id) NOT VALID;
ALTER TABLE public.organization_members ADD CHECK (ends_at IS NULL OR ends_at>starts_at) NOT VALID;
ALTER TABLE public.platform_subscriptions ADD COLUMN starts_at timestamptz NOT NULL DEFAULT now()-interval '1 day';
ALTER TABLE public.platform_subscriptions ADD COLUMN ends_at timestamptz;
CREATE TABLE public.platform_plan_versions(id uuid PRIMARY KEY,effective_from timestamptz NOT NULL,
 effective_to timestamptz,included_seats integer NOT NULL);
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text,
 PRIMARY KEY (role_key,module_key,permission_key));
CREATE TABLE public.canonical_access_grants(organization_id uuid,user_id uuid,ends_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.platform_access_grants(organization_id uuid,user_id uuid,external_email text,ends_at timestamptz,archived_at timestamptz);
CREATE TABLE public.project_access_grants(organization_id uuid,user_id uuid,external_email text,ends_at timestamptz,archived_at timestamptz);
CREATE TABLE public.hr_employees(organization_id uuid,user_id uuid);
INSERT INTO public.platform_plan_versions VALUES
 ('50000000-0000-4000-8000-000000000001',now()-interval '1 day',NULL,50);
INSERT INTO public.canonical_module_registry VALUES ('projects',true);
INSERT INTO public.canonical_plan_entitlements VALUES ('50000000-0000-4000-8000-000000000001','module.projects',true);
INSERT INTO public.canonical_role_permissions VALUES
 ('member','profile','READ'),('member','profile','WRITE'),('member','projects','READ');
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT ('20000000-0000-4000-8000-0000000000'||lpad(n::text,2,'0'))::uuid,
  'claim-'||n||'@example.test',CASE WHEN n<>24 THEN now() END FROM generate_series(21,26) n;

DROP VIEW public.canonical_tenant_seats;
CREATE VIEW public.canonical_tenant_seats AS
 SELECT o.id AS organization_id,'test'::text AS plan_code,
   least(v.included_seats,coalesce(nullif(current_setting('fixture.claim_limit',true),'')::int,v.included_seats)) AS seats_limit,
   seats.used AS seats_used,seats.reserved AS seats_reserved,
   greatest(least(v.included_seats,coalesce(nullif(current_setting('fixture.claim_limit',true),'')::int,v.included_seats))-seats.used-seats.reserved,0) AS seats_available
 FROM public.organizations o JOIN public.platform_subscriptions s ON s.organization_id=o.id AND s.is_current
 JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
 CROSS JOIN LATERAL (
   SELECT (SELECT count(DISTINCT m.user_id) FROM public.organization_members m WHERE m.organization_id=o.id
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL) AS used,
    (SELECT count(DISTINCT lower(i.email)) FROM public.admin_user_invitations i WHERE i.organization_id=o.id
      AND i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp()
      AND (i.invited_user_id IS NULL OR NOT EXISTS(SELECT FROM public.organization_members m
          WHERE m.organization_id=o.id AND m.user_id=i.invited_user_id AND m.status='active'))) AS reserved
 ) seats;

CREATE OR REPLACE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.current_organization_role($1) IN ('tenant_admin','tenant_owner')
 AND current_setting('fixture.blocked',true)='no'
 AND $4='tenant' AND $5 IS NULL
 AND (($2='admin' AND $3='ADMIN') OR ($2 IN ('profile','projects') AND
   $3 IN ('READ','SHARE','WRITE') AND current_setting('fixture.deny_share',true)<>'yes'))
$$;

\ir admin-tenant-invitation-commands.sql
\ir admin-tenant-invitation-claim.sql

CREATE FUNCTION public.claim_fixture_org() RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT '10000000-0000-4000-8000-000000000001'::uuid
$$;
CREATE FUNCTION public.claim_fixture_invite(integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('60000000-0000-4000-8000-00000000000'||$1)::uuid
$$;
CREATE FUNCTION public.claim_fixture_account(integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('20000000-0000-4000-8000-0000000000'||lpad($1::text,2,'0'))::uuid
$$;
CREATE TEMP TABLE test_tokens(id integer PRIMARY KEY,token text NOT NULL);
GRANT SELECT,INSERT ON test_tokens TO authenticated;
CREATE FUNCTION public.claim_fixture_prepare(p_id integer,p_account integer) RETURNS void LANGUAGE sql SECURITY INVOKER AS $$
 INSERT INTO pg_temp.test_tokens VALUES(p_id,(public.p6_admin_invitation_claim_prepare(public.claim_fixture_org(),
   public.claim_fixture_invite(p_id),public.claim_fixture_account(p_account),'Synthetic prepare fixture')->>'token'))
$$;
CREATE FUNCTION public.claim_fixture_verify(p_id integer,p_token_id integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_invitation_claim_verify(public.claim_fixture_org(),public.claim_fixture_invite(p_id),
   (SELECT token FROM pg_temp.test_tokens WHERE id=p_token_id))
$$;
CREATE FUNCTION public.claim_fixture_activate(p_id integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_invitation_claim_activate(public.claim_fixture_org(),public.claim_fixture_invite(p_id),'Synthetic activation fixture')
$$;
CREATE FUNCTION public.claim_fixture_expect(p_error text,p_action text,p_id integer,p_account integer)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 IF p_action='prepare' THEN
  PERFORM public.claim_fixture_prepare(p_id,p_account);
 ELSIF p_action='verify' THEN
  PERFORM public.claim_fixture_verify(p_id,p_account);
 ELSE
  PERFORM public.claim_fixture_activate(p_id);
 END IF;
 RAISE EXCEPTION 'expected failure %',p_error;
EXCEPTION WHEN OTHERS THEN IF SQLERRM<>p_error THEN RAISE; END IF;
END
$$;
DO $acl$
BEGIN
 IF has_table_privilege('authenticated','p6one_admin_invite_claim.proofs','SELECT')
   OR has_table_privilege('authenticated','p6one_admin_invite_claim.proofs','INSERT')
   OR has_function_privilege('authenticated','p6one_admin_invite_claim.check_issuer(uuid,uuid,text)','EXECUTE')
   OR has_function_privilege('anon','public.p6_admin_invitation_claim_verify(uuid,uuid,text)','EXECUTE')
   OR has_function_privilege('service_role','public.p6_admin_invitation_claim_activate(uuid,uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Unsafe claim ACL'; END IF;
END
$acl$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.deny_share='no';
SELECT public.fixture_invite('create_invitation',3,'{"email":"claim-21@example.test","role":"member","module_keys":["projects","profile"]}') IS NOT NULL;
SELECT public.fixture_invite('create_invitation',4,'{"email":"claim-22@example.test","role":"member","module_keys":["profile"]}') IS NOT NULL;
SELECT public.fixture_invite('create_invitation',5,'{"email":"claim-23@example.test","role":"member","module_keys":["profile","projects"]}') IS NOT NULL;
SELECT public.fixture_invite('create_invitation',6,'{"email":"claim-24@example.test","role":"member","module_keys":["profile","projects"]}') IS NOT NULL;
SELECT public.fixture_invite('create_invitation',7,'{"email":"claim-25@example.test","role":"member","module_keys":["profile","projects"]}') IS NOT NULL;
SET fixture.aal='aal1';
SELECT public.claim_fixture_expect('MFA_REQUIRED','prepare',3,21);
SET fixture.aal='aal2';
SELECT public.claim_fixture_expect('INVITATION_PARTIAL_PROFILE_UNSUPPORTED','prepare',4,22);
SELECT public.claim_fixture_expect('INVITATION_IDENTITY_UNVERIFIED','prepare',6,24);
SELECT public.claim_fixture_expect('INVITATION_IDENTITY_UNVERIFIED','prepare',3,22);
SELECT public.claim_fixture_expect('INVITATION_PROOF_DENIED','activate',3,0);
RESET ROLE;

INSERT INTO public.project_access_grants VALUES(public.claim_fixture_org(),NULL,'CLAIM-25@example.test',NULL,NULL);
SET ROLE authenticated;
SELECT public.claim_fixture_expect('CONFLICT','prepare',7,25);
SET fixture.deny_share='yes';
SELECT public.claim_fixture_expect('ROLE_DENIED','prepare',3,21);
SET fixture.deny_share='no';
DO $assert_claim_status$ BEGIN
 IF NOT EXISTS(SELECT FROM public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(3)) AS r
 WHERE r->>'state'='unprepared' AND NOT (r?'token'))
 THEN RAISE EXCEPTION 'Unexpected claim status'; END IF;
END $assert_claim_status$;
SELECT public.claim_fixture_prepare(3,21);
DO $assert_claim_status$ BEGIN
 IF NOT EXISTS(SELECT FROM public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(3)) AS r
 WHERE r->>'state'='awaiting_verification' AND NOT (r?'token'))
 THEN RAISE EXCEPTION 'Unexpected claim status'; END IF;
END $assert_claim_status$;

SELECT public.claim_fixture_prepare(5,23);
SELECT public.claim_fixture_expect('CONFLICT','prepare',3,21);
SET fixture.actor='20000000-0000-4000-8000-000000000022';
SELECT public.claim_fixture_expect('INVITATION_PROOF_DENIED','verify',3,3);
SET fixture.actor='20000000-0000-4000-8000-000000000021';
SET fixture.aal='aal1';
SELECT public.claim_fixture_expect('MFA_REQUIRED','verify',3,3);
SET fixture.aal='aal2';
SELECT public.claim_fixture_verify(3,3)->>'state' AS verified;
SELECT public.claim_fixture_expect('INVITATION_PROOF_DENIED','verify',3,3);
SELECT public.claim_fixture_expect('ENTITLEMENT_DENIED','activate',3,0);
RESET ROLE;

DO $no_activation_yet$
BEGIN
 IF EXISTS(SELECT FROM public.organization_members WHERE organization_id=public.claim_fixture_org() AND user_id=public.claim_fixture_account(21))
    OR (SELECT status FROM public.admin_user_invitations WHERE id=public.claim_fixture_invite(3))<>'pending'
    OR EXISTS(SELECT FROM p6one_admin_invite_claim.proofs p JOIN pg_temp.test_tokens t
      ON p.invitation_id=public.claim_fixture_invite(t.id) WHERE encode(p.token_sha256,'hex')=t.token)
 THEN RAISE EXCEPTION 'Proof alone changed authority or stored a token'; END IF;
END
$no_activation_yet$;

UPDATE p6one_admin_invite_claim.proofs SET prepared_at=clock_timestamp()-interval '1 day',expires_at=clock_timestamp()-interval '1 hour'
 WHERE invitation_id=public.claim_fixture_invite(5);
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000023';
SELECT public.claim_fixture_expect('INVITATION_PROOF_DENIED','verify',5,5);
SET fixture.actor='20000000-0000-4000-8000-000000000001';
SELECT public.claim_fixture_expect('ROLE_DENIED','activate',3,0);
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.deny_share='yes';
SELECT public.claim_fixture_expect('ROLE_DENIED','activate',3,0);
DO $assert_claim_status$ BEGIN
 IF NOT EXISTS(SELECT FROM public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(3)) AS r
 WHERE r->>'state'='verified' AND NOT (r?'token'))
 THEN RAISE EXCEPTION 'Unexpected claim status'; END IF;
END $assert_claim_status$;

SET fixture.deny_share='no';
SET fixture.claim_limit='1';
SELECT public.claim_fixture_expect('SEAT_LIMIT_EXCEEDED','activate',3,0);
SET fixture.claim_limit='50';
RESET ROLE;

UPDATE public.canonical_plan_entitlements SET enabled=false WHERE entitlement_key='module.projects';
SET ROLE authenticated;
SELECT public.claim_fixture_expect('INVITATION_PARTIAL_PROFILE_UNSUPPORTED','activate',3,0);
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=true WHERE entitlement_key='module.projects';
INSERT INTO public.canonical_role_permissions VALUES ('member','projects','APPROVE');
SET ROLE authenticated;
SELECT public.claim_fixture_expect('ROLE_DENIED','activate',3,0);
RESET ROLE;
DELETE FROM public.canonical_role_permissions WHERE role_key='member' AND module_key='projects' AND permission_key='APPROVE';

CREATE TEMP TABLE before_seats AS SELECT * FROM public.canonical_tenant_seats WHERE organization_id=public.claim_fixture_org();
SET ROLE authenticated;
SELECT public.claim_fixture_activate(3)->>'state' AS activated;
DO $assert_claim_status$ BEGIN
 IF NOT EXISTS(SELECT FROM public.p6_admin_invitation_claim_status(public.claim_fixture_org(),public.claim_fixture_invite(3)) AS r
 WHERE r->>'state'='activated' AND NOT (r?'token'))
 THEN RAISE EXCEPTION 'Unexpected claim status'; END IF;
END $assert_claim_status$;

SELECT public.claim_fixture_expect('CONFLICT','activate',3,0);
RESET ROLE;
DO $proof$
BEGIN
 IF NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id=public.claim_fixture_org()
       AND user_id=public.claim_fixture_account(21) AND role='member' AND status='active')
    OR NOT EXISTS(SELECT FROM public.admin_user_invitations WHERE id=public.claim_fixture_invite(3)
       AND status='accepted' AND accepted_at IS NOT NULL AND sent_at IS NULL AND invited_user_id=public.claim_fixture_account(21))
    OR 3<>(SELECT count(*) FROM public.canonical_audit_events WHERE target_id=public.claim_fixture_invite(3)
       AND action_key IN ('admin.invitation_claim.prepare','admin.invitation_claim.verify','admin.invitation_claim.activate'))
    OR EXISTS(SELECT FROM public.canonical_audit_events a JOIN pg_temp.test_tokens t ON a.metadata::text LIKE '%'||t.token||'%')
    OR NOT EXISTS(SELECT FROM public.canonical_tenant_seats s JOIN pg_temp.before_seats b USING(organization_id)
       WHERE s.seats_used=b.seats_used+1 AND s.seats_reserved=b.seats_reserved-1)
 THEN RAISE EXCEPTION 'Activation, one-seat conversion or no-token audit invariant failed'; END IF;
END
$proof$;

\ir admin-tenant-invitation-claim-rollback.sql

DO $rollback$
BEGIN
 IF to_regprocedure('public.p6_admin_invitation_claim_activate(uuid,uuid,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_claim_status(uuid,uuid)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb)') IS NULL
    OR NOT EXISTS(SELECT FROM p6one_admin_invite_claim.proofs WHERE invitation_id=public.claim_fixture_invite(3)
       AND activated_at IS NOT NULL)
    OR NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id=public.claim_fixture_org()
       AND user_id=public.claim_fixture_account(21) AND status='active')
    OR has_schema_privilege('authenticated','p6one_admin_invite_claim','USAGE')
 THEN RAISE EXCEPTION 'Rollback altered business state or kept command authority'; END IF;
END
$rollback$;
SELECT 'ADMIN_INVITATION_SINGLE_USE_REAUTHORIZED_SEAT_CONVERSION_AND_ROLLBACK_QUALIFIED' AS proof;
