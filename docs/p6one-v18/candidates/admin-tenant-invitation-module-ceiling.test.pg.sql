\set ON_ERROR_STOP on
\ir admin-tenant-invitation-claim-profile.test.pg.sql
\ir admin-tenant-invitation-claim-profile.sql

CREATE TEMP TABLE preexisting_invitation_contract AS
 SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl FROM pg_proc WHERE oid IN (
 'p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean)'::regprocedure,
 'p6one_admin_invite_claim.activate(uuid,uuid,text)'::regprocedure,
 'public.p6_admin_invitation_claim_activate(uuid,uuid,text)'::regprocedure,
 'public.p6one_authorize(uuid,text,text,text,uuid)'::regprocedure
 );
\ir admin-tenant-invitation-module-ceiling.sql

BEGIN;
SET LOCAL fixture.actor='20000000-0000-4000-8000-000000000003';
SET LOCAL fixture.aal='aal2';
SET LOCAL fixture.session='active';
SET LOCAL fixture.blocked='no';
SET LOCAL fixture.deny_share='no';
INSERT INTO public.canonical_role_permissions VALUES ('member','finance','READ');
UPDATE public.canonical_plan_entitlements SET enabled=true WHERE entitlement_key='module.finance';
UPDATE public.admin_user_invitations SET module_keys=ARRAY['projects'] WHERE id=public.claim_fixture_invite(4);
SET LOCAL ROLE authenticated;
SELECT public.claim_fixture_expect('INVITATION_PARTIAL_PROFILE_UNSUPPORTED','prepare',4,22);
RESET ROLE;

DO $test$
DECLARE tenant constant uuid := public.claim_fixture_org();
 outside_tenant constant uuid := '10000000-0000-4000-8000-000000000002';
 recipient constant uuid := public.claim_fixture_account(22);
 invite constant uuid := public.claim_fixture_invite(4);
 plan constant uuid := '50000000-0000-4000-8000-000000000001';
 accepted constant timestamptz := clock_timestamp();
 reason constant text := 'Synthetic partial scope fixture';
BEGIN
 IF EXISTS (SELECT FROM p6one_admin_invite_claim.membership_module_ceilings)
    OR EXISTS(SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) role_name WHERE
      has_table_privilege(role_name,'p6one_admin_invite_claim.membership_module_ceilings','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
      OR has_function_privilege(role_name,'p6one_admin_invite_claim.module_excluded(uuid,uuid,text)','EXECUTE')
      OR has_function_privilege(role_name,'p6one_admin_invite_claim.bind_partial_module_ceiling(uuid,uuid,text)','EXECUTE'))
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='p6one_admin_invite_claim.membership_module_ceilings'::regclass
      AND relrowsecurity AND relforcerowsecurity)
 THEN RAISE EXCEPTION 'Ceiling is public or pre-populated'; END IF;

 BEGIN
  PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(tenant,invite,reason);
  RAISE EXCEPTION 'Pending invitation could persist a ceiling';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'INVITATION_PROOF_DENIED' THEN RAISE; END IF; END;

 -- Model the future post-activation state after the real public RPC refused the
 -- partial profile. These synthetic writes are rolled back by the test below.
 UPDATE public.admin_user_invitations SET status='accepted',accepted_at=accepted,invited_user_id=recipient WHERE id=invite;
 INSERT INTO p6one_admin_invite_claim.proofs(invitation_id,organization_id,issuer_id,user_id,plan_version_id,token_sha256,
   expires_at,prepared_at,verified_at,activated_at)
 VALUES(invite,tenant,auth.uid(),recipient,plan,decode(repeat('42',32),'hex'),
   accepted+interval '1 minute',accepted-interval '2 minutes',accepted-interval '1 minute',accepted);
 INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at,ends_at)
 SELECT tenant,recipient,'member','active',accepted-interval '1 second',ends_at FROM public.admin_user_invitations WHERE id=invite;

 BEGIN
  PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(outside_tenant,invite,reason);
  RAISE EXCEPTION 'Partial ceiling wrote against another tenant';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 PERFORM set_config('fixture.deny_share','yes',true);
 BEGIN
  PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(tenant,invite,reason);
  RAISE EXCEPTION 'Ceiling ignored an explicit delegation denial';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.deny_share','no',true);

 UPDATE public.platform_subscriptions SET ends_at=accepted-interval '1 second' WHERE organization_id=tenant AND is_current;
 BEGIN
  PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(tenant,invite,reason);
  RAISE EXCEPTION 'Ceiling persisted under an expired licence';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ENTITLEMENT_DENIED' THEN RAISE; END IF; END;
 UPDATE public.platform_subscriptions SET ends_at=NULL WHERE organization_id=tenant AND is_current;
 PERFORM p6one_admin_invite_claim.bind_partial_module_ceiling(tenant,invite,reason);
 IF (SELECT module_keys FROM p6one_admin_invite_claim.membership_module_ceilings WHERE organization_id=tenant AND user_id=recipient)
    IS DISTINCT FROM ARRAY['projects']
    OR p6one_admin_invite_claim.module_excluded(tenant,recipient,'projects')
    OR NOT p6one_admin_invite_claim.module_excluded(tenant,recipient,'finance')
    OR NOT p6one_admin_invite_claim.module_excluded(tenant,recipient,'future_module')
    OR p6one_admin_invite_claim.module_excluded(outside_tenant,recipient,'finance')
 THEN RAISE EXCEPTION 'Prospective veto does not match the invited tenant and closed modules'; END IF;

 BEGIN
  DELETE FROM public.organization_members WHERE organization_id=tenant AND user_id=recipient;
  RAISE EXCEPTION 'Deleting membership silently discarded the ceiling';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END
$test$;
ROLLBACK;
\ir admin-tenant-invitation-module-ceiling-rollback.sql

DO $rollback$
BEGIN
 IF to_regclass('p6one_admin_invite_claim.membership_module_ceilings') IS NOT NULL
 OR EXISTS(SELECT FROM preexisting_invitation_contract old JOIN pg_proc restored USING(oid)
   WHERE pg_get_functiondef(restored.oid) IS DISTINCT FROM old.definition OR restored.proacl::text IS DISTINCT FROM old.acl)
 THEN RAISE EXCEPTION 'Ceiling or rollback altered the existing invitation or authorization contract'; END IF;
END
$rollback$;
\echo ADM04_PRIVATE_MODULE_CEILING_AND_ROLLBACK_QUALIFIED
