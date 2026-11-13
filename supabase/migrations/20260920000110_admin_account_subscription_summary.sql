-- ONEPILOT Admin SaaS account subscription read model.
-- Exposes tenant plan/capacity totals without exposing other users or billing secrets.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_account_subscription_summary(p_organization_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $$
DECLARE
  actor uuid := auth.uid();
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.is_platform_superadmin() AND NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id=p_organization_id AND m.user_id=actor AND m.status='active'
      AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
  ) THEN
    RAISE EXCEPTION 'ACTIVE_MEMBERSHIP_REQUIRED' USING ERRCODE='42501';
  END IF;

  SELECT jsonb_build_object(
    'organization_id',p_organization_id,
    'plan_key',c.plan_key,
    'plan_name',p.name,
    'plan_status',p.status,
    'plan_version',v.version,
    'billing_status',COALESCE(c.billing_status,'not_configured'),
    'billing_cycle',c.billing_cycle,
    'currency',v.currency,
    'price_monthly',v.price_monthly,
    'price_annual',v.price_annual,
    'seats_limit',c.seats_limit,
    'seats_used',(SELECT count(DISTINCT m.user_id) FROM public.organization_members m WHERE m.organization_id=p_organization_id AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())),
    'seats_reserved',(SELECT count(DISTINCT lower(i.email)) FROM public.admin_user_invitations i WHERE i.organization_id=p_organization_id AND i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp() AND NOT EXISTS (SELECT 1 FROM public.organization_members m JOIN auth.users u ON u.id=m.user_id WHERE m.organization_id=i.organization_id AND lower(u.email)=lower(i.email) AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL)),
    'seats_available',CASE WHEN c.seats_limit IS NULL THEN NULL ELSE GREATEST(c.seats_limit
      -(SELECT count(DISTINCT m.user_id) FROM public.organization_members m WHERE m.organization_id=p_organization_id AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp()))
      -(SELECT count(DISTINCT lower(i.email)) FROM public.admin_user_invitations i WHERE i.organization_id=p_organization_id AND i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp() AND NOT EXISTS (SELECT 1 FROM public.organization_members m JOIN auth.users u ON u.id=m.user_id WHERE m.organization_id=i.organization_id AND lower(u.email)=lower(i.email) AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL)),0) END,
    'trial_starts_at',c.trial_starts_at,
    'trial_ends_at',c.trial_ends_at,
    'subscription_starts_at',c.subscription_starts_at,
    'subscription_ends_at',c.subscription_ends_at,
    'current_period_end',c.current_period_end,
    'modules',COALESCE(v.entitlements,'[]'::jsonb),
    'quotas',COALESCE(v.quotas,'{}'::jsonb),
    'billing_source',COALESCE(s.source,'not_connected')
  ) INTO result
  FROM public.organization_admin_capacity c
  LEFT JOIN public.platform_plan_versions v ON v.id=c.plan_version_id
  LEFT JOIN public.platform_plans p ON p.id=v.plan_id
  LEFT JOIN public.platform_subscriptions s ON s.organization_id=c.organization_id AND s.is_current
  WHERE c.organization_id=p_organization_id;

  RETURN COALESCE(result,jsonb_build_object('organization_id',p_organization_id,'billing_status','not_configured','billing_source','not_connected','modules','[]'::jsonb,'quotas','{}'::jsonb));
END $$;

REVOKE ALL ON FUNCTION public.get_account_subscription_summary(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_account_subscription_summary(uuid) TO authenticated;
COMMENT ON FUNCTION public.get_account_subscription_summary(uuid) IS 'Active-member tenant subscription summary without other-user identity data or payment secrets.';

COMMIT;
