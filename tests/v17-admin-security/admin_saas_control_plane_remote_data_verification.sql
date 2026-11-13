-- Read-only post-cutover evidence for the QA DEV plan and tenant subscription.
WITH qa_plan AS (
  SELECT p.id, p.code, p.name, p.status, p.featured,
         v.id AS version_id, v.version, v.currency, v.price_monthly,
         v.price_annual, v.included_seats, v.trial_days, v.entitlements
  FROM public.platform_plans p
  JOIN LATERAL (
    SELECT pv.*
    FROM public.platform_plan_versions pv
    WHERE pv.plan_id = p.id
    ORDER BY pv.version DESC
    LIMIT 1
  ) v ON true
  WHERE p.code = 'qa-dev-standard'
), qa_subscription AS (
  SELECT s.id, s.organization_id, o.name AS organization_name,
         s.plan_version_id, s.billing_cycle, s.status, s.starts_at,
         s.renews_at, s.ends_at, s.is_current, s.source,
         c.plan_key, c.seats_limit,
         (SELECT count(DISTINCT m.user_id)::integer
          FROM public.organization_members m
          WHERE m.organization_id = s.organization_id
            AND m.status = 'active'
            AND m.suspended_at IS NULL
            AND m.revoked_at IS NULL) AS seats_used,
         (SELECT count(DISTINCT lower(i.email))::integer
          FROM public.admin_user_invitations i
          WHERE i.organization_id = s.organization_id
            AND i.status IN ('pending','sent')
            AND i.revoked_at IS NULL
            AND i.expires_at > statement_timestamp()
            AND NOT EXISTS (
              SELECT 1 FROM public.organization_members m
              JOIN auth.users u ON u.id = m.user_id
              WHERE m.organization_id = i.organization_id
                AND lower(u.email) = lower(i.email)
                AND m.status = 'active'
                AND m.suspended_at IS NULL
                AND m.revoked_at IS NULL
            )) AS seats_reserved
  FROM public.platform_subscriptions s
  JOIN public.organizations o ON o.id = s.organization_id
  JOIN public.organization_admin_capacity c ON c.organization_id = s.organization_id
  WHERE o.name = 'OnePilot Demo' AND s.is_current
), audit_evidence AS (
  SELECT
    count(*) FILTER (WHERE action_key = 'platform_plan_version_created') AS plan_events,
    count(*) FILTER (WHERE action_key = 'subscription_assigned') AS subscription_events
  FROM public.authorization_audit_logs a
  WHERE a.resource_id IN (
    SELECT id FROM qa_plan
    UNION ALL
    SELECT id FROM qa_subscription
  )
)
SELECT jsonb_build_object(
  'plan', COALESCE((SELECT to_jsonb(p) FROM qa_plan p), '{}'::jsonb),
  'subscription', COALESCE((SELECT to_jsonb(s) FROM qa_subscription s), '{}'::jsonb),
  'audit', (SELECT to_jsonb(a) FROM audit_evidence a),
  'pass', (
    SELECT count(*) = 1
    FROM qa_plan
    WHERE status = 'active'
      AND version >= 2
      AND currency = 'EUR'
      AND price_monthly = 49
      AND price_annual = 490
      AND included_seats = 5
      AND trial_days = 14
      AND entitlements ? 'module:commerce'
      AND entitlements ? 'module:projects'
      AND entitlements ? 'scope:commerce.prospects'
      AND entitlements ? 'scope:projects.actions'
      AND entitlements ? 'permission:view'
      AND entitlements ? 'permission:edit'
      AND entitlements ? 'permission:export'
  ) AND (
    SELECT count(*) = 1
    FROM qa_subscription
    WHERE organization_name = 'OnePilot Demo'
      AND billing_cycle = 'monthly'
      AND status = 'active'
      AND is_current
      AND source = 'manual_admin'
      AND plan_key = 'qa-dev-standard'
      AND seats_limit = 5
      AND seats_limit - seats_used - seats_reserved >= 0
  ) AND (
    SELECT plan_events >= 2 AND subscription_events >= 1
    FROM audit_evidence
  )
) AS admin_saas_control_plane_remote_data_verification;
