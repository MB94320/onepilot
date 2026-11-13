BEGIN;

DO $gate$
BEGIN
  IF to_regclass('public.admin_user_invitations') IS NULL
     OR to_regclass('public.organization_members') IS NULL
     OR to_regclass('public.profiles') IS NULL
     OR to_regclass('public.hr_employees') IS NULL
     OR to_regclass('public.platform_access_grants') IS NULL
     OR to_regclass('public.authorization_audit_logs') IS NULL
     OR to_regprocedure('public.is_platform_superadmin()') IS NULL
     OR to_regprocedure('public.has_organization_role(uuid,text[])') IS NULL THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_PREREQUISITE_MISSING';
  END IF;
END
$gate$;

CREATE OR REPLACE FUNCTION public.reconcile_admin_account_lifecycle(
  p_invitation_id uuid,
  p_target_user_id uuid DEFAULT NULL,
  p_reason text DEFAULT 'Account lifecycle reconciliation after verified authentication'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  target_id uuid := COALESCE(p_target_user_id, auth.uid());
  invitation_row public.admin_user_invitations%ROWTYPE;
  resource_row public.hr_employees%ROWTYPE;
  grant_row public.platform_access_grants%ROWTYPE;
  membership_row public.organization_members%ROWTYPE;
  target_email text;
  target_verified boolean;
  target_name text;
  is_self boolean;
  actor_is_platform_admin boolean := false;
  membership_created boolean := false;
  profile_created boolean := false;
  resource_linked boolean := false;
  grant_linked boolean := false;
  eligible_invitation_ids uuid[];
BEGIN
  IF actor_id IS NULL OR target_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_AUTH_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF length(btrim(COALESCE(p_reason,''))) < 12 THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_REASON_REQUIRED' USING ERRCODE='22023';
  END IF;

  IF p_invitation_id IS NULL THEN
    IF actor_id<>target_id THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_SELF_INVITATION_REQUIRED' USING ERRCODE='42501';
    END IF;
    SELECT lower(btrim(email)),email_confirmed_at IS NOT NULL
      INTO target_email,target_verified
    FROM auth.users WHERE id=target_id;
    IF NOT FOUND OR target_email IS NULL OR NOT target_verified THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_VERIFIED_AUTH_REQUIRED' USING ERRCODE='42501';
    END IF;
    SELECT array_agg(id ORDER BY created_at DESC)
      INTO eligible_invitation_ids
    FROM public.admin_user_invitations
    WHERE email=target_email
      AND status IN ('pending','sent','accepted')
      AND revoked_at IS NULL
      AND expires_at>statement_timestamp()
      AND (invited_user_id IS NULL OR invited_user_id=target_id);
    IF COALESCE(cardinality(eligible_invitation_ids),0)=0 THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_INVITATION_NOT_FOUND' USING ERRCODE='P0002';
    END IF;
    IF cardinality(eligible_invitation_ids)<>1 THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_INVITATION_AMBIGUOUS' USING ERRCODE='23505';
    END IF;
    p_invitation_id := eligible_invitation_ids[1];
  END IF;

  SELECT * INTO invitation_row
  FROM public.admin_user_invitations
  WHERE id=p_invitation_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_INVITATION_NOT_FOUND' USING ERRCODE='P0002';
  END IF;
  IF invitation_row.status NOT IN ('pending','sent','accepted')
     OR invitation_row.revoked_at IS NOT NULL
     OR invitation_row.expires_at <= statement_timestamp() THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_INVITATION_NOT_ELIGIBLE' USING ERRCODE='42501';
  END IF;

  is_self := actor_id=target_id;
  actor_is_platform_admin := public.is_platform_superadmin();
  IF NOT is_self
     AND NOT actor_is_platform_admin
     AND NOT public.has_organization_role(invitation_row.organization_id,ARRAY['owner','admin']) THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_FORBIDDEN' USING ERRCODE='42501';
  END IF;

  SELECT lower(btrim(email)), email_confirmed_at IS NOT NULL,
         COALESCE(NULLIF(raw_user_meta_data->>'display_name',''),
                  NULLIF(raw_user_meta_data->>'full_name',''),
                  NULLIF(concat_ws(' ',raw_user_meta_data->>'first_name',raw_user_meta_data->>'last_name'),''),
                  NULLIF(concat_ws(' ',invitation_row.first_name,invitation_row.last_name),''),
                  split_part(email,'@',1))
    INTO target_email,target_verified,target_name
  FROM auth.users
  WHERE id=target_id;
  IF NOT FOUND OR target_email IS NULL OR NOT target_verified THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_VERIFIED_AUTH_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF target_email<>lower(btrim(invitation_row.email))
     OR (SELECT count(*) FROM auth.users WHERE lower(btrim(email))=target_email)<>1 THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_IDENTITY_NOT_UNIQUE' USING ERRCODE='42501';
  END IF;
  IF invitation_row.invited_user_id IS NOT NULL AND invitation_row.invited_user_id<>target_id THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_INVITATION_IDENTITY_CONFLICT' USING ERRCODE='23505';
  END IF;

  IF invitation_row.resource_id IS NOT NULL THEN
    SELECT * INTO resource_row FROM public.hr_employees
    WHERE id=invitation_row.resource_id FOR UPDATE;
    IF NOT FOUND OR resource_row.organization_id<>invitation_row.organization_id THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_RESOURCE_TENANT_MISMATCH' USING ERRCODE='42501';
    END IF;
    IF resource_row.user_id IS NOT NULL AND resource_row.user_id<>target_id THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_RESOURCE_IDENTITY_CONFLICT' USING ERRCODE='23505';
    END IF;
  END IF;

  IF invitation_row.access_record_id IS NOT NULL THEN
    SELECT * INTO grant_row FROM public.platform_access_grants
    WHERE id=invitation_row.access_record_id FOR UPDATE;
    IF NOT FOUND OR grant_row.organization_id<>invitation_row.organization_id THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_GRANT_TENANT_MISMATCH' USING ERRCODE='42501';
    END IF;
    IF grant_row.user_id IS NOT NULL AND grant_row.user_id<>target_id THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_GRANT_IDENTITY_CONFLICT' USING ERRCODE='23505';
    END IF;
    IF invitation_row.resource_id IS NOT NULL AND grant_row.employee_id IS NOT NULL
       AND grant_row.employee_id<>invitation_row.resource_id THEN
      RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_RESOURCE_GRANT_MISMATCH' USING ERRCODE='42501';
    END IF;
  END IF;

  SELECT NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=target_id) INTO profile_created;
  INSERT INTO public.profiles(id,email,full_name,name,updated_at)
  VALUES(target_id,target_email,target_name,target_name,statement_timestamp())
  ON CONFLICT (id) DO UPDATE SET
    email=EXCLUDED.email,
    full_name=COALESCE(NULLIF(public.profiles.full_name,''),EXCLUDED.full_name),
    name=COALESCE(NULLIF(public.profiles.name,''),EXCLUDED.name),
    updated_at=statement_timestamp();
  SELECT * INTO membership_row FROM public.organization_members
  WHERE organization_id=invitation_row.organization_id AND user_id=target_id
  FOR UPDATE;
  IF FOUND AND (membership_row.status<>'active' OR membership_row.suspended_at IS NOT NULL OR membership_row.revoked_at IS NOT NULL) THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT_LIFECYCLE_MEMBERSHIP_BLOCKED' USING ERRCODE='42501';
  END IF;
  IF NOT FOUND THEN
    INSERT INTO public.organization_members(
      organization_id,user_id,role,status,starts_at,ends_at,access_type,module_keys,
      entitlement_keys,scope_keys,justification,updated_by,updated_at
    ) VALUES(
      invitation_row.organization_id,target_id,invitation_row.intended_role,'active',
      invitation_row.starts_at,invitation_row.ends_at,invitation_row.access_type,
      invitation_row.module_keys,invitation_row.entitlement_keys,invitation_row.scope_keys,
      invitation_row.reason,COALESCE(NULLIF(actor_id,target_id),invitation_row.invited_by),statement_timestamp()
    );
    membership_created := true;
  ELSE
    UPDATE public.organization_members SET
      role=invitation_row.intended_role,
      access_type=invitation_row.access_type,
      module_keys=invitation_row.module_keys,
      entitlement_keys=invitation_row.entitlement_keys,
      scope_keys=invitation_row.scope_keys,
      starts_at=invitation_row.starts_at,
      ends_at=invitation_row.ends_at,
      justification=invitation_row.reason,
      updated_by=COALESCE(NULLIF(actor_id,target_id),invitation_row.invited_by),
      updated_at=statement_timestamp()
    WHERE organization_id=invitation_row.organization_id AND user_id=target_id;
  END IF;

  IF invitation_row.resource_id IS NOT NULL AND resource_row.user_id IS NULL THEN
    UPDATE public.hr_employees SET user_id=target_id,updated_at=statement_timestamp(),
      updated_by=COALESCE(NULLIF(actor_id,target_id),invitation_row.invited_by)
    WHERE id=invitation_row.resource_id;
    resource_linked := true;
  END IF;
  IF invitation_row.access_record_id IS NOT NULL AND grant_row.user_id IS NULL THEN
    UPDATE public.platform_access_grants SET user_id=target_id,updated_at=statement_timestamp()
    WHERE id=invitation_row.access_record_id;
    grant_linked := true;
  END IF;

  IF (resource_linked OR grant_linked) AND NOT EXISTS(
    SELECT 1 FROM public.authorization_audit_logs
    WHERE organization_id=invitation_row.organization_id AND target_user_id=target_id
      AND action_key='account_lifecycle_linkage_reconciled'
      AND resource_type='admin_user_invitation' AND resource_id=invitation_row.id
  ) THEN
    INSERT INTO public.authorization_audit_logs(
      user_id,target_user_id,organization_id,module_key,submodule_key,action_key,
      resource_type,resource_id,decision,reason,decision_source,metadata
    ) VALUES(
      actor_id,target_id,invitation_row.organization_id,'administration','users',
      'account_lifecycle_linkage_reconciled','admin_user_invitation',invitation_row.id,'allow',
      btrim(p_reason),CASE WHEN is_self THEN 'system'
        WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
      jsonb_build_object('resource_id',invitation_row.resource_id,'resource_linked',resource_linked,
        'access_record_id',invitation_row.access_record_id,'grant_linked',grant_linked)
    );
  END IF;

  UPDATE public.admin_user_invitations SET
    invited_user_id=target_id,status='accepted',accepted_at=COALESCE(accepted_at,statement_timestamp()),
    updated_at=statement_timestamp()
  WHERE id=invitation_row.id;

  IF NOT EXISTS(
    SELECT 1 FROM public.authorization_audit_logs
    WHERE organization_id=invitation_row.organization_id AND target_user_id=target_id
      AND action_key='account_lifecycle_reconciled' AND resource_type='admin_user_invitation'
      AND resource_id=invitation_row.id
  ) THEN
    INSERT INTO public.authorization_audit_logs(
      user_id,target_user_id,organization_id,module_key,submodule_key,action_key,
      resource_type,resource_id,decision,reason,decision_source,metadata
    ) VALUES(
      actor_id,target_id,invitation_row.organization_id,'administration','users',
      'account_lifecycle_reconciled','admin_user_invitation',invitation_row.id,'allow',
      btrim(p_reason),CASE WHEN is_self THEN 'system'
        WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END,
      jsonb_build_object('profile_reconciled',true,'membership_created',membership_created,
        'resource_id',invitation_row.resource_id,'resource_linked',resource_linked,
        'access_record_id',invitation_row.access_record_id,'grant_linked',grant_linked,
        'role',invitation_row.intended_role,'module_keys',invitation_row.module_keys,
        'entitlement_keys',invitation_row.entitlement_keys,'scope_keys',invitation_row.scope_keys)
    );
  END IF;

  RETURN jsonb_build_object(
    'status','complete','invitation_id',invitation_row.id,
    'organization_id',invitation_row.organization_id,'user_id',target_id,
    'profile_reconciled',true,'membership_created',membership_created,
    'resource_linked',resource_linked OR invitation_row.resource_id IS NULL OR resource_row.user_id=target_id,
    'grant_linked',grant_linked OR invitation_row.access_record_id IS NULL OR grant_row.user_id=target_id
  );
END
$function$;

REVOKE ALL ON FUNCTION public.reconcile_admin_account_lifecycle(uuid,uuid,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_admin_account_lifecycle(uuid,uuid,text) TO authenticated;

COMMENT ON FUNCTION public.reconcile_admin_account_lifecycle(uuid,uuid,text) IS
  'Idempotently completes one verified invitation into profile, tenant membership, role/access, resource/grant links and immutable audit. Self completion is limited to the matching verified Auth identity; admin reconciliation is tenant authorized.';

COMMIT;
