-- ONEPILOT Admin V1 Gate 12 forward-fix.
-- Allowlisted self-service retention read + privacy-request audit compatibility.
BEGIN;

CREATE OR REPLACE FUNCTION public.list_my_applicable_retention_policies()
RETURNS TABLE (
  data_category text,
  legal_basis text,
  retention_months integer,
  action_after_expiry text,
  status text,
  scope_label text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT policy.data_category,
         policy.legal_basis,
         policy.retention_months,
         policy.action_after_expiry,
         policy.status,
         CASE
           WHEN policy.organization_id IS NULL THEN 'Plateforme'::text
           ELSE organization.name
         END AS scope_label
  FROM public.privacy_retention_policies policy
  LEFT JOIN public.organizations organization ON organization.id = policy.organization_id
  WHERE policy.status = 'active'
    AND (
      policy.organization_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.organization_members membership
        WHERE membership.organization_id = policy.organization_id
          AND membership.user_id = actor
          AND membership.status = 'active'
          AND membership.suspended_at IS NULL
          AND membership.revoked_at IS NULL
          AND membership.starts_at <= statement_timestamp()
          AND (membership.ends_at IS NULL OR membership.ends_at > statement_timestamp())
      )
    )
  ORDER BY policy.organization_id NULLS FIRST, policy.data_category;
END
$function$;

CREATE OR REPLACE FUNCTION public.submit_account_privacy_request(
  p_organization_id uuid,
  p_request_type text,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor uuid := auth.uid();
  request_id uuid;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_request_type NOT IN ('export','rectification','erasure','anonymization') THEN
    RAISE EXCEPTION 'PRIVACY_REQUEST_INVALID';
  END IF;
  IF length(btrim(COALESCE(p_reason, ''))) < 8 THEN
    RAISE EXCEPTION 'REASON_REQUIRED';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.organization_members membership
    WHERE membership.organization_id = p_organization_id
      AND membership.user_id = actor
      AND membership.status = 'active'
      AND membership.suspended_at IS NULL
      AND membership.revoked_at IS NULL
      AND membership.starts_at <= statement_timestamp()
      AND (membership.ends_at IS NULL OR membership.ends_at > statement_timestamp())
  ) THEN
    RAISE EXCEPTION 'ACTIVE_MEMBERSHIP_REQUIRED' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.account_privacy_requests(
    organization_id,
    user_id,
    request_type,
    reason
  ) VALUES (
    p_organization_id,
    actor,
    p_request_type,
    btrim(p_reason)
  )
  RETURNING account_privacy_requests.id INTO request_id;

  INSERT INTO public.authorization_audit_logs(
    user_id,
    organization_id,
    module_key,
    action_key,
    resource_type,
    resource_id,
    decision,
    decision_source,
    reason,
    metadata
  ) VALUES (
    actor,
    p_organization_id,
    'account',
    'privacy_request_submitted',
    'privacy_request',
    request_id,
    'allow',
    'system',
    btrim(p_reason),
    jsonb_build_object('request_type', p_request_type, 'initiated_by', 'self_service')
  );

  RETURN jsonb_build_object(
    'request_id', request_id,
    'status', 'submitted',
    'request_type', p_request_type
  );
END
$function$;

REVOKE ALL ON FUNCTION public.list_my_applicable_retention_policies() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.submit_account_privacy_request(uuid,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_applicable_retention_policies() TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_account_privacy_request(uuid,text,text) TO authenticated;

COMMENT ON FUNCTION public.list_my_applicable_retention_policies() IS
  'Allowlisted active retention-policy projection for the authenticated actor active memberships; platform policies included without widening table RLS or accepting a tenant identifier.';
COMMENT ON FUNCTION public.submit_account_privacy_request(uuid,text,text) IS
  'Non-destructive self-service privacy request with active-membership enforcement and immutable audit.';

COMMIT;
