BEGIN;

DO $gate$
BEGIN
  IF to_regclass('public.platform_access_grants') IS NULL
     OR to_regclass('public.authorization_audit_logs') IS NULL
     OR to_regprocedure('public.is_platform_superadmin()') IS NULL
     OR to_regprocedure('public.has_organization_role(uuid,text[])') IS NULL THEN
    RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_PREREQUISITE_MISSING';
  END IF;
END
$gate$;

CREATE OR REPLACE FUNCTION public.operate_platform_access_grant(
  p_grant_id uuid,
  p_operation text,
  p_reason text,
  p_access_level text DEFAULT NULL,
  p_submodule_keys text[] DEFAULT NULL,
  p_action_keys text[] DEFAULT NULL,
  p_can_export boolean DEFAULT NULL,
  p_can_share boolean DEFAULT NULL,
  p_starts_at timestamptz DEFAULT NULL,
  p_ends_at timestamptz DEFAULT NULL,
  p_clear_ends_at boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  operation_name text := upper(btrim(COALESCE(p_operation, '')));
  reason_text text := btrim(COALESCE(p_reason, ''));
  previous_row public.platform_access_grants%ROWTYPE;
  resulting_row public.platform_access_grants%ROWTYPE;
  actor_is_platform_admin boolean;
  source_name text;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_grant_id IS NULL OR operation_name NOT IN ('MODIFY_ACCESS', 'SUSPEND_ACCESS', 'REACTIVATE_ACCESS') THEN
    RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_INVALID_OPERATION' USING ERRCODE = '22023';
  END IF;
  IF length(reason_text) < 12 THEN
    RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO previous_row
  FROM public.platform_access_grants
  WHERE id = p_grant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_GRANT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  actor_is_platform_admin := public.is_platform_superadmin();
  IF NOT actor_is_platform_admin
     AND NOT public.has_organization_role(previous_row.organization_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  source_name := CASE WHEN actor_is_platform_admin THEN 'platform_superadmin' ELSE 'membership_role' END;

  IF operation_name = 'MODIFY_ACCESS' THEN
    IF p_access_level IS NULL AND p_submodule_keys IS NULL AND p_action_keys IS NULL
       AND p_can_export IS NULL AND p_can_share IS NULL AND p_starts_at IS NULL
       AND p_ends_at IS NULL AND NOT p_clear_ends_at THEN
      RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_NO_CHANGES' USING ERRCODE = '22023';
    END IF;
    UPDATE public.platform_access_grants
    SET access_level = COALESCE(p_access_level, access_level),
        submodule_keys = COALESCE(p_submodule_keys, submodule_keys),
        action_keys = COALESCE(p_action_keys, action_keys),
        can_export = COALESCE(p_can_export, can_export),
        can_share = COALESCE(p_can_share, can_share),
        starts_at = COALESCE(p_starts_at, starts_at),
        ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
        updated_at = statement_timestamp()
    WHERE id = p_grant_id
    RETURNING * INTO resulting_row;
  ELSIF operation_name = 'SUSPEND_ACCESS' THEN
    IF previous_row.status = 'suspended' THEN
      RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_ALREADY_SUSPENDED' USING ERRCODE = '22023';
    END IF;
    UPDATE public.platform_access_grants
    SET status = 'suspended', suspended_at = statement_timestamp(), updated_at = statement_timestamp()
    WHERE id = p_grant_id
    RETURNING * INTO resulting_row;
  ELSE
    IF previous_row.status <> 'suspended' THEN
      RAISE EXCEPTION 'ADMIN_ACCESS_OPERATOR_NOT_SUSPENDED' USING ERRCODE = '22023';
    END IF;
    UPDATE public.platform_access_grants
    SET status = 'active', suspended_at = NULL,
        starts_at = COALESCE(p_starts_at, starts_at),
        ends_at = CASE WHEN p_clear_ends_at THEN NULL ELSE COALESCE(p_ends_at, ends_at) END,
        updated_at = statement_timestamp()
    WHERE id = p_grant_id
    RETURNING * INTO resulting_row;
  END IF;

  INSERT INTO public.authorization_audit_logs (
    user_id, target_user_id, organization_id, module_key, submodule_key,
    action_key, resource_type, resource_id, decision, reason,
    decision_source, request_id, session_id, metadata
  ) VALUES (
    actor_id, resulting_row.user_id, resulting_row.organization_id,
    resulting_row.module_key, 'access_admin', lower(operation_name),
    'platform_access_grant', resulting_row.id, 'allow', reason_text,
    source_name,
    NULLIF(current_setting('request.header.x-request-id', true), ''),
    NULLIF(current_setting('request.jwt.claim.session_id', true), ''),
    jsonb_build_object(
      'previous', jsonb_build_object(
        'status', previous_row.status, 'access_level', previous_row.access_level,
        'submodule_keys', previous_row.submodule_keys, 'action_keys', previous_row.action_keys,
        'can_export', previous_row.can_export, 'can_share', previous_row.can_share,
        'starts_at', previous_row.starts_at, 'ends_at', previous_row.ends_at,
        'suspended_at', previous_row.suspended_at
      ),
      'new', jsonb_build_object(
        'status', resulting_row.status, 'access_level', resulting_row.access_level,
        'submodule_keys', resulting_row.submodule_keys, 'action_keys', resulting_row.action_keys,
        'can_export', resulting_row.can_export, 'can_share', resulting_row.can_share,
        'starts_at', resulting_row.starts_at, 'ends_at', resulting_row.ends_at,
        'suspended_at', resulting_row.suspended_at
      )
    )
  );

  RETURN jsonb_build_object(
    'id', resulting_row.id,
    'organization_id', resulting_row.organization_id,
    'user_id', resulting_row.user_id,
    'module_key', resulting_row.module_key,
    'status', resulting_row.status,
    'access_level', resulting_row.access_level,
    'submodule_keys', resulting_row.submodule_keys,
    'action_keys', resulting_row.action_keys,
    'can_export', resulting_row.can_export,
    'can_share', resulting_row.can_share,
    'starts_at', resulting_row.starts_at,
    'ends_at', resulting_row.ends_at,
    'suspended_at', resulting_row.suspended_at
  );
END
$function$;

REVOKE ALL ON FUNCTION public.operate_platform_access_grant(
  uuid, text, text, text, text[], text[], boolean, boolean, timestamptz, timestamptz, boolean
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.operate_platform_access_grant(
  uuid, text, text, text, text[], text[], boolean, boolean, timestamptz, timestamptz, boolean
) TO authenticated;

COMMENT ON FUNCTION public.operate_platform_access_grant(
  uuid, text, text, text, text[], text[], boolean, boolean, timestamptz, timestamptz, boolean
) IS 'Audited fail-closed MODIFY_ACCESS, SUSPEND_ACCESS and REACTIVATE_ACCESS operator for an existing tenant-scoped platform access grant.';

COMMIT;
