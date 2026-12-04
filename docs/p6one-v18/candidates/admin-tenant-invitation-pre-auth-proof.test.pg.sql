\set ON_ERROR_STOP on
-- SQL contract only. This isolated fixture does not register a GoTrue hook,
-- create an Auth account through a provider, or send e-mail.
CREATE ROLE supabase_auth_admin NOLOGIN;
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users,not_after timestamptz);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(auth.jwt()->>'sub','')::uuid$$;
\ir ../../../scripts/sql/admin-adm04-local-attachment-fixture.sql
\ir admin-tenant-membership-lifecycle.sql
\ir admin-tenant-invitation-commands.sql
\ir admin-tenant-invitation-claim.sql
\ir admin-tenant-invitation-pre-auth-proof.sql

INSERT INTO auth.users VALUES('10000000-0000-4000-8000-000000000001','owner@p6one.invalid',now());
INSERT INTO auth.sessions VALUES('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',now()+interval '1 hour');
INSERT INTO public.organizations VALUES('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001');
INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','owner','active');
UPDATE public.platform_plan_versions SET included_seats=10;
INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,is_current,status)
  VALUES('10000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001',true,'active');

CREATE FUNCTION public.recipe_tenant() RETURNS uuid LANGUAGE sql IMMUTABLE AS $$SELECT '10000000-0000-4000-8000-000000000003'::uuid$$;
CREATE FUNCTION public.recipe_invitation(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$SELECT ('20000000-0000-4000-8000-00000000000'||n)::uuid$$;
CREATE TEMP TABLE recipe_pre_auth_codes(id integer PRIMARY KEY,code text NOT NULL);
GRANT SELECT,INSERT ON recipe_pre_auth_codes TO authenticated;
GRANT SELECT ON recipe_pre_auth_codes TO supabase_auth_admin;

DO $$BEGIN
 IF has_function_privilege('anon','public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text)','EXECUTE')
   OR has_function_privilege('service_role','p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid)','EXECUTE')
   OR has_function_privilege('authenticated','p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid)','EXECUTE')
   OR has_function_privilege('supabase_auth_admin','public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text)','EXECUTE')
   OR has_table_privilege('supabase_auth_admin','p6one_admin_invite_claim.pre_auth_proofs','SELECT')
 THEN RAISE EXCEPTION 'Unexpected proof privileges'; END IF;
END$$;

SET ROLE authenticated;
SET request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal2","session_id":"10000000-0000-4000-8000-000000000002"}';
DO $$BEGIN
 PERFORM public.p6_admin_invitation_pre_auth_issue(public.recipe_tenant(),public.recipe_invitation(1),'Synthetic check disabled');
 RAISE EXCEPTION 'Expected disabled';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'INVITATION_PRE_AUTH_DISABLED' THEN RAISE; END IF;
END$$;
DO $$BEGIN
 FOR n IN 1..4 LOOP
  PERFORM public.p6_admin_invitation_command(public.recipe_tenant(),'create_invitation',public.recipe_invitation(n),'Synthetic pending invitation',
   jsonb_build_object('role','member','email','invited-'||n||'@p6one.invalid','module_keys',jsonb_build_array('profile','projects')));
 END LOOP;
END$$;
RESET ROLE;
SET ROLE supabase_auth_admin;
DO $off$BEGIN
 IF p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),
   'invited-1@p6one.invalid',repeat('0',64),gen_random_uuid()) THEN RAISE EXCEPTION 'Disabled verifier accepted'; END IF;
END$off$;
RESET ROLE;
UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=true;

SET ROLE authenticated;
SET request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal1","session_id":"10000000-0000-4000-8000-000000000002"}';
DO $$BEGIN
 PERFORM public.p6_admin_invitation_pre_auth_issue(public.recipe_tenant(),public.recipe_invitation(1),'Synthetic denied issuance');
 RAISE EXCEPTION 'Expected AAL2 guard';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
END$$;
SET request.jwt.claims='{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal2","session_id":"10000000-0000-4000-8000-000000000002"}';
INSERT INTO recipe_pre_auth_codes
 SELECT n,public.p6_admin_invitation_pre_auth_issue(public.recipe_tenant(),public.recipe_invitation(n),'Synthetic pre-Auth issuance')->>'code' FROM generate_series(1,4) n;
SELECT public.p6_admin_invitation_command(public.recipe_tenant(),'cancel_invitation',public.recipe_invitation(3),'Synthetic revoked invitation','{}');
RESET ROLE;
UPDATE p6one_admin_invite_claim.pre_auth_proofs SET issued_at=now()-interval '6 minutes',expires_at=now()-interval '1 minute'
 WHERE invitation_id=public.recipe_invitation(2);
-- Capacity drift: while the offer cannot honour all reserved seats, deny.
UPDATE public.platform_plan_versions SET included_seats=1;
SET ROLE supabase_auth_admin;
DO $$BEGIN
 IF p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(4),'invited-4@p6one.invalid',
  (SELECT code FROM recipe_pre_auth_codes WHERE id=4),gen_random_uuid()) THEN RAISE EXCEPTION 'Capacity drift accepted'; END IF;
END$$;
RESET ROLE;
UPDATE public.platform_plan_versions SET included_seats=10;
UPDATE public.organization_members SET suspended_at=now() WHERE organization_id=public.recipe_tenant();
SET ROLE supabase_auth_admin;
DO $owner$BEGIN
 IF p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(4),'invited-4@p6one.invalid',
  (SELECT code FROM recipe_pre_auth_codes WHERE id=4),gen_random_uuid()) THEN RAISE EXCEPTION 'Suspended issuer accepted'; END IF;
END$owner$;
RESET ROLE;
UPDATE public.organization_members SET suspended_at=NULL WHERE organization_id=public.recipe_tenant();
SET ROLE supabase_auth_admin;
DO $$
DECLARE v_code text:=(SELECT code FROM recipe_pre_auth_codes WHERE id=1);
 v_request uuid:=gen_random_uuid();
BEGIN
 IF p6one_admin_invite_claim.reserve_pre_auth(gen_random_uuid(),public.recipe_invitation(1),'invited-1@p6one.invalid',v_code,v_request)
    OR p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(4),'invited-1@p6one.invalid',v_code,v_request)
    OR p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),'uninvited@p6one.invalid',v_code,v_request)
    OR p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),'invited-1@p6one.invalid',repeat('0',64),v_request)
    OR p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(2),'invited-2@p6one.invalid',
       (SELECT code FROM recipe_pre_auth_codes WHERE id=2),v_request)
    OR p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(3),'invited-3@p6one.invalid',
       (SELECT code FROM recipe_pre_auth_codes WHERE id=3),v_request)
 THEN RAISE EXCEPTION 'Scope, secret, expiry or revocation guard failed'; END IF;
 IF NOT p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),'Invited-1@p6one.invalid',v_code,v_request)
 THEN RAISE EXCEPTION 'Valid receipt refused'; END IF;
 IF p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),'invited-1@p6one.invalid',v_code,gen_random_uuid())
    OR p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(4),'invited-4@p6one.invalid',
       (SELECT code FROM recipe_pre_auth_codes WHERE id=4),v_request)
 THEN RAISE EXCEPTION 'Replay or Auth request reuse accepted'; END IF;
END$$;
RESET ROLE;

DO $$BEGIN
 IF (SELECT count(*) FROM auth.users)<>1 OR (SELECT count(*) FROM public.organization_members)<>1
    OR EXISTS(SELECT FROM public.admin_user_invitations WHERE sent_at IS NOT NULL OR invited_user_id IS NOT NULL OR accepted_at IS NOT NULL)
    OR EXISTS(SELECT FROM p6one_admin_invite_claim.proofs)
    OR (SELECT count(*) FROM p6one_admin_invite_claim.pre_auth_proofs WHERE reserved_at IS NOT NULL)<>1
    OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.invitation_pre_auth.reserve')<>1
    OR EXISTS(SELECT FROM p6one_admin_invite_claim.pre_auth_proofs p CROSS JOIN recipe_pre_auth_codes t WHERE strpos(to_jsonb(p)::text,t.code)>0)
    OR EXISTS(SELECT FROM public.canonical_audit_events a CROSS JOIN recipe_pre_auth_codes t WHERE strpos(a.metadata::text,t.code)>0)
 THEN RAISE EXCEPTION 'Unexpected mutation or recoverable secret'; END IF;
END$$;
\ir admin-tenant-invitation-pre-auth-proof-rollback.sql
DO $$BEGIN
 IF to_regprocedure('public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text)') IS NOT NULL
    OR to_regprocedure('p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid)') IS NOT NULL
    OR has_schema_privilege('supabase_auth_admin','p6one_admin_invite_claim','USAGE')
    OR EXISTS(SELECT FROM p6one_admin_invite_claim.pre_auth_control WHERE enabled)
    OR (SELECT count(*) FROM p6one_admin_invite_claim.pre_auth_proofs WHERE reserved_at IS NOT NULL)<>1
 THEN RAISE EXCEPTION 'Rollback retained authority or erased reservation'; END IF;
END$$;
SELECT 'ADM04_PRE_AUTH_SQL_PASS scope=local_sql_only closed_by_default=true first_use=true replay_denied=true wrong_scope_denied=true expired_denied=true revoked_denied=true capacity_drift_denied=true suspended_owner_denied=true rollback=true created_accounts=0 sent_mail=0' AS proof;
