\set ON_ERROR_STOP on
\ir admin-platform-company-membership-lifecycle.test.pg.sql
\ir admin-platform-company-membership-lifecycle.sql

-- Model the persisted output of the canonical invitation activation, whose full workflow
-- is covered by admin-tenant-invitation-claim.test.pg.sql.
CREATE TABLE public.admin_user_invitations(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations,
 invited_by uuid NOT NULL REFERENCES auth.users,invited_user_id uuid REFERENCES auth.users,
 status text NOT NULL,intended_role text NOT NULL,access_type text NOT NULL,
 accepted_at timestamptz,revoked_at timestamptz,sent_at timestamptz
);
ALTER TABLE public.admin_user_invitations ENABLE ROW LEVEL SECURITY;
CREATE TABLE p6one_admin_invite_claim.proofs(
 invitation_id uuid PRIMARY KEY REFERENCES public.admin_user_invitations,
 organization_id uuid NOT NULL REFERENCES public.organizations,issuer_id uuid NOT NULL REFERENCES auth.users,
 user_id uuid NOT NULL REFERENCES auth.users,expires_at timestamptz NOT NULL,
 verified_at timestamptz,activated_at timestamptz,
 CHECK (activated_at IS NULL OR (verified_at IS NOT NULL AND activated_at>=verified_at AND activated_at<expires_at))
);
ALTER TABLE p6one_admin_invite_claim.proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.proofs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_invite_claim.proofs FROM PUBLIC,anon,authenticated,service_role;

INSERT INTO auth.users(id,role,email_confirmed_at,raw_app_meta_data)
SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'authenticated',now(),'{}'
FROM generate_series(19,23) i;
INSERT INTO public.platform_superadmins(user_id) VALUES('20000000-0000-4000-8000-000000000023');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at,ends_at)
SELECT '10000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 'member','active',now()-CASE WHEN i=20 THEN interval '8 minutes' ELSE interval '11 minutes' END,now()+interval '1 day'
FROM generate_series(19,23) i;
UPDATE public.organization_members SET starts_at=now()-interval '11 minutes',ends_at=now()+interval '1 hour'
WHERE organization_id='10000000-0000-4000-8000-000000000001' AND user_id='20000000-0000-4000-8000-000000000017';
INSERT INTO public.admin_user_invitations(id,organization_id,invited_by,invited_user_id,status,intended_role,access_type,accepted_at)
SELECT ('40000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 ('10000000-0000-4000-8000-00000000000'||CASE WHEN i=19 THEN 2 ELSE 1 END)::uuid,
 '20000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
 CASE WHEN i=21 THEN 'pending' ELSE 'accepted' END,'member','subscription',
 CASE WHEN i<>21 THEN now()-CASE WHEN i=22 THEN interval '9 minutes' ELSE interval '10 minutes' END END
FROM unnest(ARRAY[17,19,20,21,22,23]) i;
INSERT INTO p6one_admin_invite_claim.proofs(invitation_id,organization_id,issuer_id,user_id,expires_at,verified_at,activated_at)
SELECT id,organization_id,invited_by,invited_user_id,now()-interval '2 minutes',now()-interval '12 minutes',
 CASE WHEN status='accepted' THEN accepted_at-CASE WHEN id='40000000-0000-4000-8000-000000000022' THEN interval '1 minute' ELSE interval '0 minutes' END END
FROM public.admin_user_invitations;

CREATE TEMP TABLE provenance_baseline AS SELECT oid,prosrc,proacl::text acl,proowner FROM pg_proc WHERE oid IN (
 'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
 'p6one_admin_organization_members.read_page(uuid,uuid)'::regprocedure
);
\ir admin-platform-company-membership-provenance.sql

CREATE FUNCTION public.fixture_provenance_member(p_user int) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER AS $$
 SELECT value FROM jsonb_array_elements(public.p6_admin_platform_organization_members('10000000-0000-4000-8000-000000000001')->'members')
 WHERE value->>'user_id'='20000000-0000-4000-8000-'||lpad(p_user::text,12,'0')
$$;
DO $$
BEGIN
 IF EXISTS(SELECT FROM unnest(ARRAY['anon','authenticated','service_role']) r
  WHERE has_function_privilege(r,'p6one_admin_company_administrator.eligible_membership_target(uuid,uuid,timestamptz)','EXECUTE'))
 THEN RAISE EXCEPTION 'Private attestation guard is executable by an untrusted role'; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000006';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.seats='1';
DO $$
DECLARE target int; readback jsonb; revision text;
BEGIN
 readback:=public.fixture_provenance_member(17);
 IF readback->>'can_manage_administrator' IS DISTINCT FROM 'true' OR readback->>'lifecycle_revision' IS NULL
 THEN RAISE EXCEPTION 'Original accepted invitation did not qualify the current membership'; END IF;
 FOREACH target IN ARRAY ARRAY[19,20,21,22,23] LOOP
  readback:=public.fixture_provenance_member(target);
  IF readback->>'can_manage_administrator' IS DISTINCT FROM 'false' OR readback->>'lifecycle_revision' IS NOT NULL
  THEN RAISE EXCEPTION 'Untrusted membership projected a control, case %',target; END IF;
  BEGIN PERFORM public.fixture_company_lifecycle('suspend_membership','00000000000000000000000000000000',target);
   RAISE EXCEPTION 'Control passed without an exact activated proof, case %',target;
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 END LOOP;
 IF public.fixture_company_admin(17)#>>'{result,role}' IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Promotion refused for the proven ordinary member'; END IF;
 IF public.fixture_company_admin(17,p_expected=>'admin',p_new=>'member')#>>'{result,role}' IS DISTINCT FROM 'member'
 THEN RAISE EXCEPTION 'Return to ordinary member was refused'; END IF;
 revision:=public.fixture_provenance_member(17)->>'lifecycle_revision';
 IF public.fixture_company_lifecycle('suspend_membership',revision,17)#>>'{result,status}' IS DISTINCT FROM 'suspended'
 THEN RAISE EXCEPTION 'Suspension refused for the proven ordinary member'; END IF;
 revision:=public.fixture_provenance_member(17)->>'lifecycle_revision';
 IF public.fixture_company_lifecycle('reactivate_membership',revision,17)#>>'{result,status}' IS DISTINCT FROM 'active'
 THEN RAISE EXCEPTION 'Reactivation refused for the proven ordinary member'; END IF;
 revision:=public.fixture_provenance_member(17)->>'lifecycle_revision';
 IF public.fixture_company_lifecycle('revoke_membership',revision,17)#>>'{result,status}' IS DISTINCT FROM 'revoked'
 THEN RAISE EXCEPTION 'Revocation refused for the proven ordinary member'; END IF;
END
$$;
RESET ROLE;

\ir admin-platform-company-membership-provenance-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM provenance_baseline base JOIN pg_proc active USING (oid)
  WHERE active.prosrc IS DISTINCT FROM base.prosrc OR active.proacl::text IS DISTINCT FROM base.acl OR active.proowner IS DISTINCT FROM base.proowner)
 OR to_regprocedure('p6one_admin_company_administrator.eligible_membership_target(uuid,uuid,timestamptz)') IS NOT NULL
 OR (SELECT count(*) FROM p6one_admin_invite_claim.proofs WHERE activated_at IS NOT NULL)<>5
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE organization_id='10000000-0000-4000-8000-000000000001'
  AND target_id='20000000-0000-4000-8000-000000000017' AND metadata->>'scope'='platform'
  AND action_key IN ('admin.set_membership_role','admin.suspend_membership','admin.reactivate_membership','admin.revoke_membership'))<>5
 OR NOT EXISTS(SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
  AND user_id='20000000-0000-4000-8000-000000000017' AND status='revoked' AND role='member')
 THEN RAISE EXCEPTION 'Rollback or retained proof, state and audit mismatch'; END IF;
END
$$;
\echo ADMIN_PLATFORM_COMPANY_MEMBERSHIP_PROVENANCE_PASS
