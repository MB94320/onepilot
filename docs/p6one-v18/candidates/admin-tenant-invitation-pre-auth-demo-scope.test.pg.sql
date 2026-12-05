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

ALTER TABLE auth.users ADD COLUMN created_at timestamptz;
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

\ir admin-tenant-invitation-pre-auth-demo-transport.sql

UPDATE public.admin_user_invitations SET ends_at=statement_timestamp()+interval '19 minutes';
-- The existing private GoTrue hook must reject a valid proof for a different invitation.
UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=true;
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal2","session_id":"10000000-0000-4000-8000-000000000002"}',false) IS NOT NULL;
INSERT INTO recipe_pre_auth_codes
 SELECT 2,public.p6_admin_invitation_pre_auth_issue(public.recipe_tenant(),public.recipe_invitation(2),'Synthetic legacy proof')->>'code';
RESET ROLE;
UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=false;

\ir admin-tenant-invitation-pre-auth-demo-scope.sql

INSERT INTO p6one_admin_invite_claim.pre_auth_demo_transport(organization_id,invitation_id) VALUES(public.recipe_tenant(),public.recipe_invitation(1));
UPDATE p6one_admin_invite_claim.pre_auth_control SET enabled=true;
SET ROLE authenticated;
DO $issue$BEGIN
 PERFORM public.p6_admin_invitation_pre_auth_issue(public.recipe_tenant(),public.recipe_invitation(3),'Synthetic other eligible invitation');
 RAISE EXCEPTION 'OUT_OF_SCOPE_ISSUE_SUCCEEDED';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM <> 'INVITATION_PRE_AUTH_SCOPE_DENIED' THEN RAISE; END IF;
END$issue$;
INSERT INTO recipe_pre_auth_codes
 SELECT 1,public.p6_admin_invitation_pre_auth_issue(public.recipe_tenant(),public.recipe_invitation(1),'Synthetic exact proof')->>'code';
RESET ROLE;
SET ROLE supabase_auth_admin;
DO $legacy$BEGIN
 IF p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(2),
   'invited-2@p6one.invalid',(SELECT code FROM recipe_pre_auth_codes WHERE id=2),gen_random_uuid())
 THEN RAISE EXCEPTION 'LEGACY_WRONG_SCOPE_SUCCEEDED'; END IF;
END$legacy$;
RESET ROLE;
SET ROLE service_role;
DO $service$BEGIN
 IF public.p6_admin_invitation_pre_auth_demo_reserve(gen_random_uuid(),public.recipe_invitation(1),
   'invited-1@p6one.invalid',repeat('0',64),gen_random_uuid())
 THEN RAISE EXCEPTION 'CROSS_TENANT_SUCCEEDED'; END IF;
END$service$;
RESET ROLE;
-- Emulate an interruption followed by the invitation reaching its DB expiry.
UPDATE public.admin_user_invitations SET ends_at=statement_timestamp() - interval '1 second' WHERE id=public.recipe_invitation(1);
SET ROLE supabase_auth_admin;
DO $expired$BEGIN
 IF p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),
   'invited-1@p6one.invalid',(SELECT code FROM recipe_pre_auth_codes WHERE id=1),gen_random_uuid())
 THEN RAISE EXCEPTION 'EXPIRED_INVITATION_SUCCEEDED'; END IF;
END$expired$;
RESET ROLE;
UPDATE public.admin_user_invitations SET ends_at=statement_timestamp()+interval '10 minutes' WHERE id=public.recipe_invitation(1);
SET ROLE supabase_auth_admin;
DO $exact$BEGIN
 IF NOT p6one_admin_invite_claim.reserve_pre_auth(public.recipe_tenant(),public.recipe_invitation(1),
   'invited-1@p6one.invalid',(SELECT code FROM recipe_pre_auth_codes WHERE id=1),gen_random_uuid())
 THEN RAISE EXCEPTION 'EXACT_LEGACY_SCOPE_REFUSED'; END IF;
END$exact$;
RESET ROLE;

\ir admin-tenant-invitation-pre-auth-demo-scope-rollback.sql

DO $final$BEGIN
 IF (SELECT enabled FROM p6one_admin_invite_claim.pre_auth_control)
  OR (SELECT count(*) FROM p6one_admin_invite_claim.pre_auth_proofs WHERE reserved_at IS NOT NULL)<>1
  OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.invitation_pre_auth.reserve')<>1
  OR (SELECT count(*) FROM auth.users)<>1
  OR EXISTS(SELECT FROM public.admin_user_invitations WHERE sent_at IS NOT NULL)
 THEN RAISE EXCEPTION 'ROLLBACK_OR_NO_SIDE_EFFECTS_FAILED'; END IF;
END$final$;
SELECT 'ADM04_EXACT_SELECTION_PASS scope_issuance=one legacy_reservation=one service_cross_tenant=denied expired=denied rollback_closed=true no_new_account=true no_email=true';
