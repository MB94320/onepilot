CREATE OR REPLACE FUNCTION public.test_assert(p_condition boolean, p_message text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(p_condition, false) THEN
    RAISE EXCEPTION 'ASSERTION_FAILED: %', p_message;
  END IF;
END
$$;

SELECT public.test_assert(
  (SELECT count(*) = 1 FROM public.platform_plans WHERE code = 'pro' AND featured),
  'Pro is the single highlighted editorial offer'
);
SELECT public.test_assert(
  (SELECT count(*) = 0 FROM public.platform_plans WHERE code <> 'pro' AND featured),
  'No other plan is highlighted'
);
SELECT public.test_assert(
  (SELECT price_monthly = 24.90 AND price_annual = 249.00 AND trial_days = 15 AND included_seats = 5
   FROM public.platform_plan_versions v
   JOIN public.platform_plans p ON p.id = v.plan_id
   WHERE p.code = 'pro' AND v.effective_to IS NULL),
  'Pro current version has canonical price trial and seats'
);
SELECT public.test_assert(
  (SELECT bool_and(
      (p.code='solo' AND v.price_annual=149.00)
      OR (p.code='pro' AND v.price_annual=249.00)
      OR (p.code='business-360' AND v.price_annual=399.00)
      OR (p.code='enterprise' AND v.price_annual IS NULL)
    )
   FROM public.platform_plan_versions v
   JOIN public.platform_plans p ON p.id=v.plan_id
   WHERE p.code IN ('solo','pro','business-360','enterprise') AND v.effective_to IS NULL),
  'Annual references represent twelve months for ten monthly payments'
);
SELECT public.test_assert(
  (SELECT bool_and(jsonb_array_length(v.benefits) >= 4 AND jsonb_array_length(v.entitlements) > 0)
   FROM public.platform_plan_versions v
   JOIN public.platform_plans p ON p.id = v.plan_id
   WHERE p.code IN ('solo','pro','business-360','enterprise') AND v.effective_to IS NULL),
  'All commercial versions expose benefits and real entitlements'
);

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
SELECT public.test_assert(
  (SELECT value->>'plan_code'='business-360'
      AND value->>'plan_name'='Business 360'
      AND value->>'billing_cycle'='monthly'
      AND value->>'status'='active'
      AND value->>'subscription_id' IS NOT NULL
   FROM (SELECT public.get_account_subscription_summary('10000000-0000-4000-8000-000000000001') value) canonical),
  'Canonical read model follows the current subscription and plan version'
);
SELECT public.test_assert(
  (SELECT s.plan_version_id = v.id
   FROM public.platform_subscriptions s
   JOIN public.platform_plan_versions v ON v.id = s.plan_version_id
   JOIN public.platform_plans p ON p.id = v.plan_id
   WHERE s.organization_id='10000000-0000-4000-8000-000000000001'
     AND s.is_current
     AND p.code='business-360'
     AND v.effective_to IS NULL),
  'OnePilot Demo current subscription explicitly follows the canonical Business 360 version'
);
SELECT public.test_assert(
  (SELECT c.plan_version_id = s.plan_version_id AND c.seats_limit = v.included_seats
   FROM public.organization_admin_capacity c
   JOIN public.platform_subscriptions s ON s.organization_id=c.organization_id AND s.is_current
   JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
   WHERE c.organization_id='10000000-0000-4000-8000-000000000001'),
  'OnePilot Demo capacity follows the exact canonical subscription version'
);
SELECT public.test_assert(
  (SELECT count(*)=1 FROM public.authorization_audit_logs
   WHERE action_key='subscription_plan_version_migrated'
     AND organization_id='10000000-0000-4000-8000-000000000001'),
  'Explicit Business 360 version migration is audited exactly once'
);
UPDATE public.organization_admin_capacity
SET plan_key='company'
WHERE organization_id='10000000-0000-4000-8000-000000000001';
SELECT public.test_assert(
  (SELECT value->>'plan_code'='business-360'
   FROM (SELECT public.get_account_subscription_summary('10000000-0000-4000-8000-000000000001') value) canonical),
  'Canonical read model never falls back to the legacy capacity plan key'
);
SELECT public.test_assert(
  (SELECT count(*) = 4
   FROM public.platform_plans p
   JOIN public.platform_plan_versions v ON v.plan_id = p.id AND v.effective_to IS NULL
   WHERE p.is_public AND NOT p.is_qa_only AND p.status = 'active'),
  'Exactly four public non-QA commercial offers remain'
);
SELECT public.test_assert(
  (SELECT count(*) >= 4 FROM public.authorization_audit_logs
   WHERE action_key = 'platform_plan_version_created'
     AND reason LIKE 'Alignement final Pricing Admin V1%'),
  'Versioned pricing forward fix is audited'
);

SELECT 'ADMIN_PRICING_EXPERIENCE_PG17_PASS';
