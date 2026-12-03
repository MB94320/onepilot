-- Candidate only: existing, verified Auth account; full base member profile; no delivery.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_invite_claim') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_claim_prepare(uuid,uuid,uuid,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_claim_verify(uuid,uuid,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_claim_activate(uuid,uuid,text)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_claim_status(uuid,uuid)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_invitation_command(uuid,text,uuid,text,jsonb)') IS NULL
    OR md5(pg_get_functiondef(to_regprocedure('p6one_admin_membership.require_authority(uuid)')))
       IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
    OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR to_regclass('public.canonical_tenant_seats') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_INVITATION_CLAIM_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_invite_claim;
REVOKE ALL ON SCHEMA p6one_admin_invite_claim FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_invite_claim TO authenticated;
CREATE TABLE p6one_admin_invite_claim.proofs(
 invitation_id uuid PRIMARY KEY REFERENCES public.admin_user_invitations(id),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 issuer_id uuid NOT NULL REFERENCES auth.users(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 plan_version_id uuid NOT NULL,
 token_sha256 bytea NOT NULL UNIQUE CHECK(octet_length(token_sha256)=32),
 expires_at timestamptz NOT NULL,
 prepared_at timestamptz NOT NULL,
 verified_at timestamptz,
 activated_at timestamptz,
 CHECK (expires_at>prepared_at),
 CHECK (verified_at IS NULL OR (verified_at>=prepared_at AND verified_at<expires_at)),
 CHECK (activated_at IS NULL OR (verified_at IS NOT NULL AND activated_at>=verified_at AND activated_at<expires_at))
);
ALTER TABLE p6one_admin_invite_claim.proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.proofs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_invite_claim.proofs FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_admin_invite_claim.lock_invitation(p_tenant uuid,p_invitation uuid)
RETURNS public.admin_user_invitations LANGUAGE plpgsql SET search_path=pg_catalog AS $lock$
DECLARE v_inv public.admin_user_invitations%ROWTYPE;
BEGIN
 PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_inv FROM public.admin_user_invitations
 WHERE id=p_invitation AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_inv.status<>'pending' OR v_inv.sent_at IS NOT NULL OR v_inv.revoked_at IS NOT NULL
    OR v_inv.accepted_at IS NOT NULL OR v_inv.invited_user_id IS NOT NULL
    OR v_inv.expires_at<=clock_timestamp()
    OR v_inv.starts_at IS NULL OR v_inv.starts_at>clock_timestamp()
    OR (v_inv.ends_at IS NOT NULL AND v_inv.ends_at<=clock_timestamp())
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
 IF v_inv.intended_role<>'member' OR v_inv.access_type<>'subscription'
    OR cardinality(v_inv.entitlement_keys) IS DISTINCT FROM 0 OR cardinality(v_inv.scope_keys) IS DISTINCT FROM 0
    OR to_jsonb(v_inv)->>'resource_id' IS NOT NULL OR to_jsonb(v_inv)->>'access_record_id' IS NOT NULL
    OR NOT EXISTS(SELECT FROM public.canonical_audit_events a
      WHERE a.organization_id=p_tenant AND a.target_id=p_invitation AND a.actor_user_id=v_inv.invited_by
        AND a.action_key='admin.create_invitation' AND a.target_type='invitation' AND a.result='success'
        AND a.metadata#>>'{after,email_sent}'='false')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_inv;
END
$lock$;

CREATE FUNCTION p6one_admin_invite_claim.lock_recipient(p_tenant uuid,p_user uuid,p_email text)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $recipient$
BEGIN
 IF p_user IS NULL OR EXISTS(SELECT FROM public.platform_superadmins WHERE user_id=p_user)
    OR EXISTS(SELECT FROM public.organizations WHERE id=p_tenant AND owner_user_id=p_user)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM auth.users WHERE id=p_user AND lower(btrim(email))=lower(btrim(p_email))
   AND email_confirmed_at IS NOT NULL AND deleted_at IS NULL
   AND (banned_until IS NULL OR banned_until<=clock_timestamp()) FOR SHARE;
 IF NOT FOUND OR 1<>(SELECT count(*) FROM auth.users WHERE lower(btrim(email))=lower(btrim(p_email)))
 THEN RAISE EXCEPTION 'INVITATION_IDENTITY_UNVERIFIED' USING ERRCODE='42501'; END IF;

 IF EXISTS(SELECT FROM public.organization_members WHERE organization_id=p_tenant AND user_id=p_user)
    OR EXISTS(SELECT FROM public.canonical_access_grants WHERE organization_id=p_tenant AND user_id=p_user
      AND revoked_at IS NULL AND (ends_at IS NULL OR ends_at>clock_timestamp()))
    OR EXISTS(SELECT FROM public.platform_access_grants WHERE organization_id=p_tenant
      AND (user_id=p_user OR lower(btrim(external_email))=lower(btrim(p_email)))
      AND archived_at IS NULL AND (ends_at IS NULL OR ends_at>clock_timestamp()))
    OR EXISTS(SELECT FROM public.project_access_grants WHERE organization_id=p_tenant
      AND (user_id=p_user OR lower(btrim(external_email))=lower(btrim(p_email)))
      AND archived_at IS NULL AND (ends_at IS NULL OR ends_at>clock_timestamp()))
    OR EXISTS(SELECT FROM public.hr_employees WHERE organization_id=p_tenant AND user_id=p_user)
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
END
$recipient$;

CREATE FUNCTION p6one_admin_invite_claim.check_profile(p_inv public.admin_user_invitations,p_actor_required boolean)
RETURNS uuid LANGUAGE plpgsql SET search_path=pg_catalog AS $profile$
DECLARE
 v_plan uuid;
 v_target_modules text[];
 v_prepared_modules text[];
 v_permission record;
BEGIN
 SELECT DISTINCT s.plan_version_id INTO v_plan FROM public.platform_subscriptions s
 JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
 WHERE s.organization_id=p_inv.organization_id AND s.is_current AND s.status IN ('active','trialing')
 AND s.starts_at<=clock_timestamp() AND (s.ends_at IS NULL OR s.ends_at>clock_timestamp())
 AND v.effective_from<=clock_timestamp() AND (v.effective_to IS NULL OR v.effective_to>clock_timestamp());
 IF v_plan IS NULL THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.platform_subscriptions s WHERE s.organization_id=p_inv.organization_id
   AND s.is_current AND s.plan_version_id=v_plan FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;
 IF 1<>(SELECT count(*) FROM public.platform_subscriptions s WHERE s.organization_id=p_inv.organization_id AND s.is_current)
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

 -- No partial membership is representable on this schema. Only the complete
 -- licensed role profile is allowed, and no implicit approval/administration.
 SELECT array_agg(DISTINCT r.module_key ORDER BY r.module_key) INTO v_target_modules
 FROM public.canonical_role_permissions r
 JOIN public.canonical_module_registry m ON m.module_key=r.module_key
 JOIN public.canonical_plan_entitlements e ON e.plan_version_id=v_plan AND e.enabled AND e.entitlement_key='module.'||m.module_key
 WHERE r.role_key='member';
 SELECT array_agg(DISTINCT key ORDER BY key) INTO v_prepared_modules FROM unnest(p_inv.module_keys) key;
 IF v_target_modules IS NULL OR v_prepared_modules IS DISTINCT FROM v_target_modules
    OR EXISTS(SELECT FROM public.canonical_module_registry m WHERE m.module_key=ANY(v_target_modules) AND m.active IS DISTINCT FROM true)
 THEN RAISE EXCEPTION 'INVITATION_PARTIAL_PROFILE_UNSUPPORTED' USING ERRCODE='42501'; END IF;

 FOR v_permission IN SELECT module_key,permission_key FROM public.canonical_role_permissions
   WHERE role_key='member' AND module_key=ANY(v_target_modules)
 LOOP
   IF v_permission.permission_key NOT IN ('READ','WRITE') THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   IF p_actor_required AND (
      public.p6one_authorize(p_inv.organization_id,v_permission.module_key,'SHARE','tenant',NULL) IS DISTINCT FROM true
      OR public.p6one_authorize(p_inv.organization_id,v_permission.module_key,v_permission.permission_key,'tenant',NULL) IS DISTINCT FROM true
   ) THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 END LOOP;
 RETURN v_plan;
END
$profile$;

CREATE FUNCTION p6one_admin_invite_claim.check_issuer(p_tenant uuid,p_issuer uuid,p_reason text)
RETURNS text LANGUAGE plpgsql SET search_path=pg_catalog AS $issuer$
DECLARE v_authority text;
BEGIN
 IF p_issuer IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF length(btrim(coalesce(p_reason,'')))<12 OR length(p_reason)>2000
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 v_authority:=p6one_admin_membership.require_authority(p_tenant);
 PERFORM 1 FROM public.organization_members WHERE organization_id=p_tenant AND user_id=p_issuer
   AND CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END=v_authority
   AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL
   AND starts_at<=clock_timestamp() AND (ends_at IS NULL OR ends_at>clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_authority;
END
$issuer$;

CREATE FUNCTION p6one_admin_invite_claim.prepare(p_tenant uuid,p_invitation uuid,p_user uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $prepare$
DECLARE
 v_inv public.admin_user_invitations%ROWTYPE;
 v_proof p6one_admin_invite_claim.proofs%ROWTYPE;
 v_authority text;
 v_token text;
 v_now timestamptz;
 v_plan uuid;
BEGIN
 PERFORM p6one_admin_membership.require_authority(p_tenant);
 v_inv:=p6one_admin_invite_claim.lock_invitation(p_tenant,p_invitation);
 v_authority:=p6one_admin_invite_claim.check_issuer(p_tenant,v_inv.invited_by,p_reason);
 IF p_user=auth.uid() THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_admin_invite_claim.lock_recipient(p_tenant,p_user,v_inv.email);
 v_plan:=p6one_admin_invite_claim.check_profile(v_inv,true);
 v_now:=clock_timestamp();
 v_token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 BEGIN
   INSERT INTO p6one_admin_invite_claim.proofs(invitation_id,organization_id,issuer_id,user_id,plan_version_id,token_sha256,expires_at,prepared_at)
   VALUES(p_invitation,p_tenant,auth.uid(),p_user,v_plan,sha256(convert_to(v_token,'UTF8')),
      least(v_now+interval '30 minutes',v_inv.expires_at,v_inv.ends_at),v_now)
   RETURNING * INTO STRICT v_proof;
 EXCEPTION WHEN unique_violation THEN
   RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';
 END;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'admin.invitation_claim.prepare','invitation',p_invitation,'success',
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'user_id',p_user,'expires_at',v_proof.expires_at));
 RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,'user_id',p_user,
   'state','awaiting_verification','expires_at',v_proof.expires_at,'token',v_token);
END
$prepare$;

CREATE FUNCTION p6one_admin_invite_claim.verify(p_tenant uuid,p_invitation uuid,p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $verify$
DECLARE
 v_inv public.admin_user_invitations%ROWTYPE;
 v_proof p6one_admin_invite_claim.proofs%ROWTYPE;
 v_now timestamptz;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p6one_session_read.require_active(true) IS NULL THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_token IS NULL OR length(p_token)<>64 OR p_token !~ '^[0-9a-f]{64}$'
 THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;
 -- Avoid exposing invitation state or locking arbitrary rows for invalid tokens.
 IF NOT EXISTS(SELECT FROM p6one_admin_invite_claim.proofs
   WHERE invitation_id=p_invitation AND organization_id=p_tenant AND user_id=auth.uid()
   AND token_sha256=sha256(convert_to(p_token,'UTF8')) AND verified_at IS NULL AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;

 v_inv:=p6one_admin_invite_claim.lock_invitation(p_tenant,p_invitation);
 SELECT * INTO v_proof FROM p6one_admin_invite_claim.proofs
 WHERE invitation_id=p_invitation AND organization_id=p_tenant AND user_id=auth.uid()
   AND token_sha256=sha256(convert_to(p_token,'UTF8')) AND verified_at IS NULL AND expires_at>clock_timestamp()
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_admin_invite_claim.lock_recipient(p_tenant,auth.uid(),v_inv.email);
 IF p6one_admin_invite_claim.check_profile(v_inv,false) IS DISTINCT FROM v_proof.plan_version_id
 THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;
 v_now:=clock_timestamp();
 IF v_proof.expires_at<=v_now OR v_inv.expires_at<=v_now THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;
 UPDATE p6one_admin_invite_claim.proofs SET verified_at=v_now WHERE invitation_id=p_invitation;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'admin.invitation_claim.verify','invitation',p_invitation,'success',
   jsonb_build_object('verified_at',v_now));
 RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,'user_id',auth.uid(),
   'state','verified','expires_at',v_proof.expires_at);
END
$verify$;

CREATE FUNCTION p6one_admin_invite_claim.activate(p_tenant uuid,p_invitation uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $activate$
DECLARE
 v_inv public.admin_user_invitations%ROWTYPE;
 v_proof p6one_admin_invite_claim.proofs%ROWTYPE;
 v_seats public.canonical_tenant_seats%ROWTYPE;
 v_after public.canonical_tenant_seats%ROWTYPE;
 v_authority text;
 v_now timestamptz;
BEGIN
 PERFORM p6one_admin_membership.require_authority(p_tenant);
 v_inv:=p6one_admin_invite_claim.lock_invitation(p_tenant,p_invitation);
 v_authority:=p6one_admin_invite_claim.check_issuer(p_tenant,v_inv.invited_by,p_reason);
 SELECT * INTO v_proof FROM p6one_admin_invite_claim.proofs
 WHERE invitation_id=p_invitation AND organization_id=p_tenant AND issuer_id=auth.uid()
   AND verified_at IS NOT NULL AND activated_at IS NULL AND expires_at>clock_timestamp()
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_admin_invite_claim.lock_recipient(p_tenant,v_proof.user_id,v_inv.email);
 IF p6one_admin_invite_claim.check_profile(v_inv,true) IS DISTINCT FROM v_proof.plan_version_id
 THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_seats FROM public.canonical_tenant_seats WHERE organization_id=p_tenant;
 IF NOT FOUND OR v_seats.seats_limit IS NULL OR v_seats.seats_used IS NULL OR v_seats.seats_reserved IS NULL
    OR v_seats.seats_reserved<1 OR v_seats.seats_used+v_seats.seats_reserved>v_seats.seats_limit
 THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
 v_now:=clock_timestamp();
 IF v_proof.expires_at<=v_now OR v_inv.expires_at<=v_now OR (v_inv.ends_at IS NOT NULL AND v_inv.ends_at<=v_now)
 THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;

 -- End the reservation before inserting the active membership, within one transaction.
 UPDATE public.admin_user_invitations SET status='accepted',accepted_at=v_now,updated_at=v_now,invited_user_id=v_proof.user_id
 WHERE id=p_invitation AND organization_id=p_tenant;
 BEGIN
   INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at,ends_at)
   VALUES(p_tenant,v_proof.user_id,'member','active',statement_timestamp(),v_inv.ends_at);
 EXCEPTION WHEN unique_violation THEN
   RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023';
 END;
 SELECT * INTO v_after FROM public.canonical_tenant_seats WHERE organization_id=p_tenant;
 IF NOT FOUND OR v_after.seats_used IS DISTINCT FROM v_seats.seats_used+1
    OR v_after.seats_reserved IS DISTINCT FROM v_seats.seats_reserved-1
    OR v_after.seats_used+v_after.seats_reserved>v_after.seats_limit
 THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
 UPDATE p6one_admin_invite_claim.proofs SET activated_at=v_now WHERE invitation_id=p_invitation;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'admin.invitation_claim.activate','invitation',p_invitation,'success',
   jsonb_build_object('authority_source',v_authority,'reason',btrim(p_reason),'user_id',v_proof.user_id,
     'role','member','plan_version_id',v_proof.plan_version_id,'module_keys',v_inv.module_keys,
     'seat_used_before',v_seats.seats_used,'seat_reserved_before',v_seats.seats_reserved));
 RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,'user_id',v_proof.user_id,
   'state','activated','role','member','accepted_at',v_now);
END
$activate$;

CREATE FUNCTION p6one_admin_invite_claim.read_status(p_tenant uuid,p_invitation uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $status$
DECLARE
 v_inv public.admin_user_invitations%ROWTYPE;
 v_proof p6one_admin_invite_claim.proofs%ROWTYPE;
 v_state text;
BEGIN
 PERFORM p6one_admin_membership.require_authority(p_tenant);
 SELECT * INTO v_inv FROM public.admin_user_invitations
 WHERE id=p_invitation AND organization_id=p_tenant AND invited_by=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT * INTO v_proof FROM p6one_admin_invite_claim.proofs
 WHERE invitation_id=p_invitation AND organization_id=p_tenant AND issuer_id=auth.uid();
 v_state:=CASE
   WHEN v_proof.activated_at IS NOT NULL THEN 'activated'
   WHEN v_inv.status<>'pending' OR v_inv.revoked_at IS NOT NULL OR v_inv.sent_at IS NOT NULL THEN 'closed'
   WHEN v_inv.expires_at<=statement_timestamp() OR v_proof.expires_at<=statement_timestamp()
     OR (v_inv.ends_at IS NOT NULL AND v_inv.ends_at<=statement_timestamp()) THEN 'expired'
   WHEN v_inv.intended_role<>'member' OR v_inv.access_type<>'subscription' THEN 'unsupported'
   WHEN v_proof.verified_at IS NOT NULL THEN 'verified'
   WHEN v_proof.prepared_at IS NOT NULL THEN 'awaiting_verification'
   ELSE 'unprepared'
 END;
 RETURN jsonb_build_object('organization_id',p_tenant,'invitation_id',p_invitation,
   'state',v_state,'expires_at',v_proof.expires_at);
END
$status$;

CREATE FUNCTION public.p6_admin_invitation_claim_status(p_tenant uuid,p_invitation uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invite_claim.read_status(p_tenant,p_invitation)
$wrapper$;

CREATE FUNCTION public.p6_admin_invitation_claim_prepare(p_tenant uuid,p_invitation uuid,p_user uuid,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invite_claim.prepare(p_tenant,p_invitation,p_user,p_reason)
$wrapper$;
CREATE FUNCTION public.p6_admin_invitation_claim_verify(p_tenant uuid,p_invitation uuid,p_token text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invite_claim.verify(p_tenant,p_invitation,p_token)
$wrapper$;
CREATE FUNCTION public.p6_admin_invitation_claim_activate(p_tenant uuid,p_invitation uuid,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_invite_claim.activate(p_tenant,p_invitation,p_reason)
$wrapper$;

REVOKE ALL ON FUNCTION p6one_admin_invite_claim.lock_invitation(uuid,uuid),p6one_admin_invite_claim.lock_recipient(uuid,uuid,text),
 p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean),p6one_admin_invite_claim.check_issuer(uuid,uuid,text),
 p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text),p6one_admin_invite_claim.verify(uuid,uuid,text),
 p6one_admin_invite_claim.activate(uuid,uuid,text),public.p6_admin_invitation_claim_prepare(uuid,uuid,uuid,text),
 public.p6_admin_invitation_claim_verify(uuid,uuid,text),public.p6_admin_invitation_claim_activate(uuid,uuid,text),
 p6one_admin_invite_claim.read_status(uuid,uuid),public.p6_admin_invitation_claim_status(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_invite_claim.prepare(uuid,uuid,uuid,text),p6one_admin_invite_claim.verify(uuid,uuid,text),
 p6one_admin_invite_claim.activate(uuid,uuid,text),public.p6_admin_invitation_claim_prepare(uuid,uuid,uuid,text),
 public.p6_admin_invitation_claim_verify(uuid,uuid,text),public.p6_admin_invitation_claim_activate(uuid,uuid,text),
 p6one_admin_invite_claim.read_status(uuid,uuid),public.p6_admin_invitation_claim_status(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
