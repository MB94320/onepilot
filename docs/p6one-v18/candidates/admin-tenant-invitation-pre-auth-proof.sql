-- LOCAL FOUNDATION ONLY. No Auth hook, account provisioning or e-mail delivery.
-- Do not deploy before qualifying a private credential transport into Auth and
-- reconciling reservations with the provider's final outcome.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regrole('supabase_auth_admin') IS NULL
    OR to_regprocedure('p6one_admin_invite_claim.lock_invitation(uuid,uuid)') IS NULL
    OR to_regprocedure('p6one_admin_invite_claim.check_issuer(uuid,uuid,text)') IS NULL
    OR to_regprocedure('p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean)') IS NULL
    OR to_regclass('p6one_admin_invite_claim.proofs') IS NULL
    OR has_schema_privilege('supabase_auth_admin','p6one_admin_invite_claim','USAGE')
    OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'INVITATION_PRE_AUTH_PREREQUISITES'; END IF;
END
$preflight$;

CREATE TABLE p6one_admin_invite_claim.pre_auth_control(
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),enabled boolean NOT NULL DEFAULT false
);
INSERT INTO p6one_admin_invite_claim.pre_auth_control DEFAULT VALUES;
CREATE TABLE p6one_admin_invite_claim.pre_auth_proofs(
 invitation_id uuid PRIMARY KEY REFERENCES public.admin_user_invitations(id),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 issuer_id uuid NOT NULL REFERENCES auth.users(id),
 recipient_email text NOT NULL CHECK (recipient_email=lower(btrim(recipient_email))),
 plan_version_id uuid NOT NULL,
 token_sha256 bytea NOT NULL UNIQUE CHECK (octet_length(token_sha256)=32),
 issued_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL CHECK (expires_at>issued_at AND expires_at<=issued_at+interval '5 minutes'),
 reserved_at timestamptz,
 auth_request_id uuid UNIQUE,
 CHECK ((reserved_at IS NULL)=(auth_request_id IS NULL)),
 CHECK (reserved_at IS NULL OR (reserved_at>=issued_at AND reserved_at<expires_at))
);
-- An in-flight provider reservation is never silently reassigned or retried.
CREATE UNIQUE INDEX pre_auth_reserved_recipient ON p6one_admin_invite_claim.pre_auth_proofs(recipient_email) WHERE reserved_at IS NOT NULL;
ALTER TABLE p6one_admin_invite_claim.pre_auth_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.pre_auth_control FORCE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.pre_auth_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.pre_auth_proofs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_invite_claim.pre_auth_control,p6one_admin_invite_claim.pre_auth_proofs FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;

CREATE FUNCTION p6one_admin_invite_claim.issue_pre_auth(p_tenant uuid,p_invitation uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $issue$
DECLARE
 v_inv public.admin_user_invitations%ROWTYPE;
 v_plan uuid;
 v_now timestamptz;
 v_expires timestamptz;
 v_email text;
 v_secret text;
BEGIN
 PERFORM 1 FROM p6one_admin_invite_claim.pre_auth_control WHERE enabled FOR SHARE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'INVITATION_PRE_AUTH_DISABLED' USING ERRCODE='42501';
 END IF;
 PERFORM p6one_admin_membership.require_authority(p_tenant);
 v_inv:=p6one_admin_invite_claim.lock_invitation(p_tenant,p_invitation);
 IF p6one_admin_invite_claim.check_issuer(p_tenant,v_inv.invited_by,p_reason) IS DISTINCT FROM 'tenant_owner'
    OR NOT EXISTS(SELECT FROM public.organizations WHERE id=p_tenant AND owner_user_id=v_inv.invited_by)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 v_plan:=p6one_admin_invite_claim.check_profile(v_inv,true);
 v_email:=lower(btrim(v_inv.email));
 IF EXISTS(SELECT FROM auth.users WHERE lower(btrim(email))=v_email)
    OR EXISTS(SELECT FROM p6one_admin_invite_claim.proofs WHERE invitation_id=p_invitation)
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT FROM public.canonical_tenant_seats WHERE organization_id=p_tenant
   AND seats_reserved>=1 AND seats_used+seats_reserved<=seats_limit)
 THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
 v_now:=clock_timestamp();
 v_expires:=least(v_now+interval '5 minutes',v_inv.expires_at,v_inv.ends_at);
 IF v_expires<=v_now THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 v_secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 INSERT INTO p6one_admin_invite_claim.pre_auth_proofs(invitation_id,organization_id,issuer_id,recipient_email,plan_version_id,token_sha256,issued_at,expires_at)
 VALUES(p_invitation,p_tenant,v_inv.invited_by,v_email,v_plan,sha256(convert_to(v_secret,'UTF8')),v_now,v_expires)
 ON CONFLICT(invitation_id) DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'admin.invitation_pre_auth.issue','invitation',p_invitation,'success',
   jsonb_build_object('reason',btrim(p_reason),'expires_at',v_expires,'email_sent',false));
 RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,'expires_at',v_expires,'code',v_secret);
END
$issue$;

CREATE FUNCTION p6one_admin_invite_claim.reserve_pre_auth(p_tenant uuid,p_invitation uuid,p_email text,p_code text,p_auth_request uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $reserve$
DECLARE
 v_inv public.admin_user_invitations%ROWTYPE;
 v_proof p6one_admin_invite_claim.pre_auth_proofs%ROWTYPE;
 v_email text;
 v_hash bytea;
 v_now timestamptz;
BEGIN
 IF p_tenant IS NULL OR p_invitation IS NULL OR p_auth_request IS NULL
    OR length(coalesce(p_email,'')) NOT BETWEEN 3 AND 254
    OR length(coalesce(p_code,''))<>64 OR p_code !~ '^[0-9a-f]{64}$'
 THEN RETURN false; END IF;
 PERFORM 1 FROM p6one_admin_invite_claim.pre_auth_control WHERE enabled FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 v_email:=lower(btrim(p_email));
 v_hash:=sha256(convert_to(p_code,'UTF8'));
 IF NOT EXISTS(SELECT FROM p6one_admin_invite_claim.pre_auth_proofs
   WHERE organization_id=p_tenant AND invitation_id=p_invitation AND recipient_email=v_email
     AND token_sha256=v_hash AND reserved_at IS NULL AND expires_at>clock_timestamp())
 THEN RETURN false; END IF;
 BEGIN
  -- Same ordering as existing claim commands: organization, invitation, proof.
  v_inv:=p6one_admin_invite_claim.lock_invitation(p_tenant,p_invitation);
  SELECT * INTO v_proof FROM p6one_admin_invite_claim.pre_auth_proofs
   WHERE organization_id=p_tenant AND invitation_id=p_invitation AND recipient_email=v_email
     AND token_sha256=v_hash AND reserved_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
  IF NOT FOUND OR lower(btrim(v_inv.email)) IS DISTINCT FROM v_proof.recipient_email
     OR v_inv.invited_by IS DISTINCT FROM v_proof.issuer_id
     OR NOT EXISTS(SELECT FROM public.organizations o JOIN public.organization_members m ON m.organization_id=o.id AND m.user_id=o.owner_user_id
       WHERE o.id=p_tenant AND o.owner_user_id=v_proof.issuer_id AND m.role IN ('owner','tenant_owner') AND m.status='active'
         AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=clock_timestamp()
         AND (m.ends_at IS NULL OR m.ends_at>clock_timestamp()))
     OR EXISTS(SELECT FROM auth.users WHERE lower(btrim(email))=v_email)
     OR p6one_admin_invite_claim.check_profile(v_inv,false) IS DISTINCT FROM v_proof.plan_version_id
     OR NOT EXISTS(SELECT FROM public.canonical_tenant_seats WHERE organization_id=p_tenant
       AND seats_reserved>=1 AND seats_used+seats_reserved<=seats_limit)
  THEN RETURN false; END IF;
  v_now:=clock_timestamp();
  IF v_proof.expires_at<=v_now OR v_inv.expires_at<=v_now OR (v_inv.ends_at IS NOT NULL AND v_inv.ends_at<=v_now)
  THEN RETURN false; END IF;
  UPDATE p6one_admin_invite_claim.pre_auth_proofs SET reserved_at=v_now,auth_request_id=p_auth_request WHERE invitation_id=p_invitation;
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(v_proof.issuer_id,p_tenant,'admin.invitation_pre_auth.reserve','invitation',p_invitation,'success',
    jsonb_build_object('auth_request_id',p_auth_request,'account_created',false));
 EXCEPTION WHEN insufficient_privilege OR no_data_found OR invalid_parameter_value OR unique_violation THEN
  RETURN false;
 END;
 RETURN true;
END
$reserve$;

CREATE FUNCTION public.p6_admin_invitation_pre_auth_issue(p_tenant uuid,p_invitation uuid,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT p6one_admin_invite_claim.issue_pre_auth(p_tenant,p_invitation,p_reason)
$$;
REVOKE ALL ON FUNCTION p6one_admin_invite_claim.issue_pre_auth(uuid,uuid,text),public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text),
 p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated,service_role,supabase_auth_admin;
GRANT EXECUTE ON FUNCTION p6one_admin_invite_claim.issue_pre_auth(uuid,uuid,text),public.p6_admin_invitation_pre_auth_issue(uuid,uuid,text) TO authenticated;
-- Private Auth verifier. No PostgREST/public wrapper and no direct table grants.
GRANT USAGE ON SCHEMA p6one_admin_invite_claim TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid) TO supabase_auth_admin;
COMMIT;
