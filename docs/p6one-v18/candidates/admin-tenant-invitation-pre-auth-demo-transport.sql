-- Install after admin-tenant-invitation-pre-auth-proof.sql.
-- Both controls remain closed until the exact synthetic invitation is selected.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regclass('p6one_admin_invite_claim.pre_auth_proofs') IS NULL
    OR to_regclass('p6one_admin_invite_claim.pre_auth_control') IS NULL
    OR to_regprocedure('p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid)') IS NULL
    OR NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid='auth.users'::regclass
      AND attname='created_at' AND atttypid='timestamptz'::regtype AND NOT attisdropped)
    OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADM04_DEMO_TRANSPORT_PREREQUISITES'; END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS p6one_admin_invite_claim.pre_auth_demo_transport(
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 invitation_id uuid NOT NULL REFERENCES public.admin_user_invitations(id)
);
ALTER TABLE p6one_admin_invite_claim.pre_auth_demo_transport ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.pre_auth_demo_transport FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_invite_claim.pre_auth_demo_transport FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;

CREATE FUNCTION public.p6_admin_invitation_pre_auth_demo_reserve(
 p_tenant uuid,p_invitation uuid,p_email text,p_code text,p_auth_request uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $reserve$
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'service_role'
   OR p_email IS NULL OR p_email !~ '^[a-z0-9][a-z0-9._+-]{0,62}@p6one[.]invalid$'
 THEN RETURN false; END IF;
 -- Lock in the same order used by the rollback and the proof operations.
 PERFORM FROM p6one_admin_invite_claim.pre_auth_control WHERE enabled FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM FROM p6one_admin_invite_claim.pre_auth_demo_transport
  WHERE organization_id=p_tenant AND invitation_id=p_invitation FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN p6one_admin_invite_claim.reserve_pre_auth(p_tenant,p_invitation,p_email,p_code,p_auth_request);
END
$reserve$;

CREATE FUNCTION public.p6_admin_invitation_pre_auth_demo_reconcile(
 p_tenant uuid,p_invitation uuid,p_auth_request uuid,p_auth_user uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $reconcile$
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'service_role' THEN RETURN false; END IF;
 PERFORM FROM p6one_admin_invite_claim.pre_auth_control WHERE enabled FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM FROM p6one_admin_invite_claim.pre_auth_demo_transport
  WHERE organization_id=p_tenant AND invitation_id=p_invitation FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN EXISTS(
  SELECT FROM p6one_admin_invite_claim.pre_auth_proofs p
  JOIN public.admin_user_invitations i ON i.id=p.invitation_id AND i.organization_id=p.organization_id
  JOIN auth.users u ON u.id=p_auth_user AND lower(btrim(u.email))=p.recipient_email
  WHERE p.organization_id=p_tenant AND p.invitation_id=p_invitation AND p.auth_request_id=p_auth_request
    AND p.recipient_email ~ '^[a-z0-9][a-z0-9._+-]{0,62}@p6one[.]invalid$'
    AND i.status='pending' AND i.sent_at IS NULL AND i.revoked_at IS NULL AND i.accepted_at IS NULL
    AND i.invited_user_id IS NULL AND i.expires_at>statement_timestamp()
    AND (i.ends_at IS NULL OR i.ends_at>statement_timestamp())
    AND u.created_at>=p.reserved_at AND u.created_at<p.expires_at
    AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
    AND NOT EXISTS(SELECT FROM public.organization_members m WHERE m.user_id=u.id)
 );
END
$reconcile$;

REVOKE ALL ON FUNCTION
 public.p6_admin_invitation_pre_auth_demo_reserve(uuid,uuid,text,text,uuid),
 public.p6_admin_invitation_pre_auth_demo_reconcile(uuid,uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;
GRANT EXECUTE ON FUNCTION
 public.p6_admin_invitation_pre_auth_demo_reserve(uuid,uuid,text,text,uuid),
 public.p6_admin_invitation_pre_auth_demo_reconcile(uuid,uuid,uuid,uuid)
 TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
