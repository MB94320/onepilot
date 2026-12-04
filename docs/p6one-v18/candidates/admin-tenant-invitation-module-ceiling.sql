-- Prepare storage and private validation only. The existing claim RPCs continue to reject partial profiles.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regclass('p6one_admin_invite_claim.membership_module_ceilings') IS NOT NULL
 OR to_regprocedure('p6one_admin_invite_claim.member_profile(uuid,text[])') IS NULL
 OR to_regprocedure('p6one_admin_invite_claim.check_issuer(uuid,uuid,text)') IS NULL
 OR (SELECT md5(replace(prosrc,chr(13)||chr(10),chr(10))) FROM pg_proc WHERE oid=to_regprocedure(
       'p6one_admin_invite_claim.check_profile(public.admin_user_invitations,boolean)'))
       IS DISTINCT FROM 'bcb7293716459b390137796213d9a2a4'
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADM_INVITE_MODULE_CEILING_BASELINE'; END IF;
END
$preflight$;

-- One immutable initial profile per existing canonical membership. Deleting the
-- membership cannot silently remove a ceiling and allow a fresh, wider membership.
CREATE TABLE p6one_admin_invite_claim.membership_module_ceilings (
 organization_id uuid NOT NULL,
 user_id uuid NOT NULL,
 invitation_id uuid NOT NULL UNIQUE REFERENCES p6one_admin_invite_claim.proofs(invitation_id),
 module_keys text[] NOT NULL CHECK (cardinality(module_keys) BETWEEN 1 AND 20 AND array_position(module_keys,NULL) IS NULL),
 recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(organization_id,user_id),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.organization_members(organization_id,user_id) ON DELETE RESTRICT
);
ALTER TABLE p6one_admin_invite_claim.membership_module_ceilings ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_admin_invite_claim.membership_module_ceilings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_admin_invite_claim.membership_module_ceilings FROM PUBLIC,anon,authenticated,service_role;

-- An upper bound only. False preserves evaluation of licences, explicit denials,
-- role, object scope and session. Legacy memberships have no additional veto.
CREATE FUNCTION p6one_admin_invite_claim.module_excluded(p_tenant uuid,p_user uuid,p_module text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $fn$
 SELECT EXISTS (SELECT FROM p6one_admin_invite_claim.membership_module_ceilings c
   WHERE c.organization_id=p_tenant AND c.user_id=p_user
     AND NOT coalesce(p_module=ANY(c.module_keys),false));
$fn$;

-- Called only by a future, reviewed activation transaction after converting the
-- reserved seat, recording proof activation and creating the exact membership.
-- No existing public function invokes this writer.
CREATE FUNCTION p6one_admin_invite_claim.bind_partial_module_ceiling(p_tenant uuid,p_invitation uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $fn$
DECLARE v_inv public.admin_user_invitations%ROWTYPE;
 v_proof p6one_admin_invite_claim.proofs%ROWTYPE;
 v_membership public.organization_members%ROWTYPE;
 v_profile record;
 v_permission record;
BEGIN
 PERFORM FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_inv FROM public.admin_user_invitations WHERE id=p_invitation AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 PERFORM p6one_admin_invite_claim.check_issuer(p_tenant,v_inv.invited_by,p_reason);
 SELECT * INTO v_proof FROM p6one_admin_invite_claim.proofs
 WHERE invitation_id=p_invitation AND organization_id=p_tenant AND issuer_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR v_proof.activated_at IS NULL OR v_proof.verified_at IS NULL
    OR v_inv.status IS DISTINCT FROM 'accepted' OR v_inv.accepted_at IS DISTINCT FROM v_proof.activated_at
    OR v_inv.invited_user_id IS DISTINCT FROM v_proof.user_id OR v_inv.revoked_at IS NOT NULL OR v_inv.sent_at IS NOT NULL
    OR v_inv.intended_role IS DISTINCT FROM 'member' OR v_inv.access_type IS DISTINCT FROM 'subscription'
    OR cardinality(v_inv.entitlement_keys) IS DISTINCT FROM 0 OR cardinality(v_inv.scope_keys) IS DISTINCT FROM 0
 THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_membership FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_proof.user_id FOR UPDATE;
 IF NOT FOUND OR v_membership.role IS DISTINCT FROM 'member' OR v_membership.status IS DISTINCT FROM 'active'
    OR v_membership.suspended_at IS NOT NULL OR v_membership.revoked_at IS NOT NULL
    OR v_membership.starts_at IS NULL OR v_membership.starts_at<v_proof.verified_at
    OR v_membership.starts_at>v_proof.activated_at OR v_membership.ends_at IS DISTINCT FROM v_inv.ends_at
    OR (v_membership.ends_at IS NOT NULL AND v_membership.ends_at<=clock_timestamp())
 THEN RAISE EXCEPTION 'INVITATION_PROOF_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
 WHERE s.organization_id=p_tenant AND s.is_current AND s.plan_version_id=v_proof.plan_version_id
   AND s.status IN ('active','trialing') AND s.starts_at<=clock_timestamp() AND (s.ends_at IS NULL OR s.ends_at>clock_timestamp())
   AND v.effective_from<=clock_timestamp() AND (v.effective_to IS NULL OR v.effective_to>clock_timestamp())
 FOR SHARE OF s,v;
 IF NOT FOUND OR 1<>(SELECT count(*) FROM public.platform_subscriptions s WHERE s.organization_id=p_tenant AND s.is_current)
 THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_profile FROM p6one_admin_invite_claim.member_profile(v_proof.plan_version_id,v_inv.module_keys);
 IF v_profile.compatibility IS DISTINCT FROM 'selection_mismatch'
    OR cardinality(v_profile.outside_modules) IS DISTINCT FROM 0 OR cardinality(v_profile.missing_modules)<1
    OR cardinality(v_profile.selected_modules) IS DISTINCT FROM cardinality(v_inv.module_keys)
    OR coalesce(cardinality(v_profile.selected_modules),0) NOT BETWEEN 1 AND 20
    OR array_position(v_inv.module_keys,NULL) IS NOT NULL
 THEN RAISE EXCEPTION 'INVITATION_PARTIAL_PROFILE_UNSUPPORTED' USING ERRCODE='42501'; END IF;
 FOR v_permission IN SELECT module_key,permission_key FROM public.canonical_role_permissions
   WHERE role_key='member' AND module_key=ANY(v_profile.selected_modules)
 LOOP
   IF public.p6one_authorize(p_tenant,v_permission.module_key,'SHARE','tenant',NULL) IS DISTINCT FROM true
      OR public.p6one_authorize(p_tenant,v_permission.module_key,v_permission.permission_key,'tenant',NULL) IS DISTINCT FROM true
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 END LOOP;

 INSERT INTO p6one_admin_invite_claim.membership_module_ceilings(organization_id,user_id,invitation_id,module_keys)
 VALUES(p_tenant,v_proof.user_id,p_invitation,v_profile.selected_modules);
END
$fn$;

REVOKE ALL ON FUNCTION p6one_admin_invite_claim.module_excluded(uuid,uuid,text),
 p6one_admin_invite_claim.bind_partial_module_ceiling(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
