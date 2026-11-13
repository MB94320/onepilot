BEGIN;

DO $gate$
BEGIN
  IF to_regclass('public.admin_user_invitations') IS NULL
     OR to_regclass('public.organization_members') IS NULL
     OR to_regclass('public.hr_employees') IS NULL
     OR to_regclass('public.platform_access_grants') IS NULL
     OR to_regprocedure('public.is_platform_superadmin()') IS NULL
     OR to_regprocedure('public.has_organization_role(uuid,text[])') IS NULL THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISIONING_PREREQUISITE_MISSING';
  END IF;
END
$gate$;

ALTER TABLE public.admin_user_invitations
  ADD COLUMN IF NOT EXISTS resource_id uuid REFERENCES public.hr_employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS access_record_id uuid REFERENCES public.platform_access_grants(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS admin_user_invitations_resource_idx
  ON public.admin_user_invitations (organization_id, resource_id, status)
  WHERE resource_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.provision_admin_resource_account(
  p_organization_id uuid,
  p_target_user_id uuid,
  p_invitation_id uuid,
  p_resource_id uuid,
  p_access_record_id uuid,
  p_role text,
  p_access_type text,
  p_module_keys text[],
  p_entitlement_keys text[],
  p_scope_keys text[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  target_email text;
  expected_email text;
  target_verified boolean;
  resource_row public.hr_employees%ROWTYPE;
  access_row public.platform_access_grants%ROWTYPE;
  invitation_row public.admin_user_invitations%ROWTYPE;
  normalized_role text := lower(btrim(COALESCE(p_role, '')));
  normalized_access_type text := lower(btrim(COALESCE(p_access_type, '')));
  actor_is_platform_admin boolean;
  membership_created boolean := false;
BEGIN
  IF actor_id IS NULL THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  actor_is_platform_admin := public.is_platform_superadmin();
  IF NOT actor_is_platform_admin AND NOT public.has_organization_role(p_organization_id, ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF p_target_user_id IS NULL OR (p_resource_id IS NULL AND p_access_record_id IS NULL)
     OR length(btrim(COALESCE(p_reason,''))) < 12 THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_INPUT_REQUIRED' USING ERRCODE='22023';
  END IF;
  IF normalized_role NOT IN ('owner','admin','direction','project_director','project_manager','manager','rh','hr','member','reader','external_client','external_supplier')
     OR normalized_access_type NOT IN ('subscription','trial','free','promotion','pilot','partner','internal','exceptional','external_client','external_supplier','subcontractor') THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_CONTRACT_INVALID' USING ERRCODE='22023';
  END IF;
  IF normalized_role='owner' AND NOT actor_is_platform_admin THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_OWNER_FORBIDDEN' USING ERRCODE='42501';
  END IF;

  SELECT lower(btrim(email)), email_confirmed_at IS NOT NULL
    INTO target_email, target_verified
  FROM auth.users WHERE id=p_target_user_id;
  IF NOT FOUND OR target_email IS NULL THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_AUTH_USER_NOT_FOUND' USING ERRCODE='P0002'; END IF;

  IF p_resource_id IS NOT NULL THEN
    SELECT * INTO resource_row FROM public.hr_employees WHERE id=p_resource_id FOR UPDATE;
    IF NOT FOUND OR resource_row.organization_id<>p_organization_id THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_RESOURCE_TENANT_MISMATCH' USING ERRCODE='42501'; END IF;
    IF resource_row.user_id IS NOT NULL AND resource_row.user_id<>p_target_user_id THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_RESOURCE_ALREADY_LINKED' USING ERRCODE='23505'; END IF;
    expected_email := lower(btrim(COALESCE(NULLIF(resource_row.professional_email,''), NULLIF(resource_row.personal_email,''))));
  END IF;

  IF p_access_record_id IS NOT NULL THEN
    SELECT * INTO access_row FROM public.platform_access_grants WHERE id=p_access_record_id FOR UPDATE;
    IF NOT FOUND OR access_row.organization_id<>p_organization_id THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_ACCESS_TENANT_MISMATCH' USING ERRCODE='42501'; END IF;
    IF access_row.user_id IS NOT NULL AND access_row.user_id<>p_target_user_id THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_ACCESS_ALREADY_LINKED' USING ERRCODE='23505'; END IF;
    IF p_resource_id IS NOT NULL AND access_row.employee_id IS NOT NULL AND access_row.employee_id<>p_resource_id THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_RESOURCE_ACCESS_MISMATCH' USING ERRCODE='42501'; END IF;
    expected_email := COALESCE(expected_email, lower(btrim(NULLIF(access_row.external_email,''))));
  END IF;

  IF expected_email IS NULL OR expected_email<>target_email OR
     (SELECT count(*) FROM auth.users WHERE lower(btrim(email))=expected_email)<>1 THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_IDENTITY_NOT_UNIQUE' USING ERRCODE='42501';
  END IF;

  IF NOT target_verified THEN
    IF p_invitation_id IS NULL THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_VERIFICATION_REQUIRED' USING ERRCODE='42501'; END IF;
    SELECT * INTO invitation_row FROM public.admin_user_invitations WHERE id=p_invitation_id FOR UPDATE;
    IF NOT FOUND OR invitation_row.organization_id<>p_organization_id OR invitation_row.email<>target_email THEN
      RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_INVITATION_MISMATCH' USING ERRCODE='42501';
    END IF;
    UPDATE public.admin_user_invitations SET resource_id=p_resource_id, access_record_id=p_access_record_id,
      invited_user_id=p_target_user_id, status='sent', sent_at=COALESCE(sent_at,statement_timestamp()), updated_at=statement_timestamp()
    WHERE id=p_invitation_id;
    RETURN jsonb_build_object('status','verification_pending','invitation_id',p_invitation_id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_target_user_id) THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_PROFILE_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.hr_employees WHERE organization_id=p_organization_id AND user_id=p_target_user_id AND id IS DISTINCT FROM p_resource_id) THEN
    RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_USER_RESOURCE_CONFLICT' USING ERRCODE='23505';
  END IF;
  IF p_access_record_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.platform_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=p_target_user_id AND g.module_key=access_row.module_key
      AND g.archived_at IS NULL AND g.id<>p_access_record_id
  ) THEN RAISE EXCEPTION 'ADMIN_RESOURCE_PROVISION_GRANT_COLLISION' USING ERRCODE='23505'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE organization_id=p_organization_id AND user_id=p_target_user_id) THEN
    INSERT INTO public.organization_members (
      organization_id,user_id,role,status,starts_at,ends_at,access_type,module_keys,
      entitlement_keys,scope_keys,justification,updated_by
    ) VALUES (
      p_organization_id,p_target_user_id,normalized_role,'active',COALESCE(p_starts_at,statement_timestamp()),p_ends_at,
      normalized_access_type,COALESCE(p_module_keys,ARRAY[]::text[]),COALESCE(p_entitlement_keys,ARRAY[]::text[]),
      COALESCE(p_scope_keys,ARRAY[]::text[]),btrim(p_reason),actor_id
    );
    membership_created := true;
  END IF;

  IF p_resource_id IS NOT NULL THEN
    UPDATE public.hr_employees SET user_id=p_target_user_id, updated_at=statement_timestamp(), updated_by=actor_id WHERE id=p_resource_id;
  END IF;
  IF p_access_record_id IS NOT NULL THEN
    UPDATE public.platform_access_grants SET user_id=p_target_user_id, updated_at=statement_timestamp() WHERE id=p_access_record_id;
  END IF;
  UPDATE public.admin_user_invitations SET status='accepted', accepted_at=COALESCE(accepted_at,statement_timestamp()),
    invited_user_id=p_target_user_id, updated_at=statement_timestamp()
  WHERE organization_id=p_organization_id AND email=target_email AND status IN ('pending','sent')
    AND (p_invitation_id IS NULL OR id=p_invitation_id);

  INSERT INTO public.authorization_audit_logs (
    user_id,target_user_id,organization_id,module_key,submodule_key,action_key,
    resource_type,resource_id,decision,reason,decision_source,metadata
  ) VALUES (
    actor_id,p_target_user_id,p_organization_id,'administration','users','resource_account_linked',
    CASE WHEN p_resource_id IS NOT NULL THEN 'hr_employee' ELSE 'platform_access_grant' END,
    COALESCE(p_resource_id,p_access_record_id),'allow',btrim(p_reason),
    CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
    jsonb_build_object('resource_id',p_resource_id,'access_record_id',p_access_record_id,'membership_created',membership_created)
  );

  RETURN jsonb_build_object('status','linked','user_id',p_target_user_id,'resource_id',p_resource_id,
    'access_record_id',p_access_record_id,'membership_created',membership_created);
END
$function$;

REVOKE ALL ON FUNCTION public.provision_admin_resource_account(
  uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.provision_admin_resource_account(
  uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text
) TO authenticated;

COMMENT ON FUNCTION public.provision_admin_resource_account(
  uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text
) IS 'Links one uniquely verified Auth identity to one tenant resource/access, establishes a bounded membership when absent, and writes immutable authorization audit evidence.';

COMMIT;
