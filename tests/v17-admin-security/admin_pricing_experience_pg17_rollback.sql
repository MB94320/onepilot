SELECT public.test_assert(
  (SELECT count(*) = 4
   FROM public.authorization_audit_logs
   WHERE action_key = 'platform_plan_version_created'
     AND metadata->>'rollout_key' = '20260925000140'
     AND EXISTS (
       SELECT 1 FROM public.platform_plan_versions v
       WHERE v.id = (metadata->>'version_id')::uuid
         AND v.effective_to IS NOT NULL
     )),
  'Rollback retires all candidate pricing versions without deleting history'
);
SELECT public.test_assert(
  (SELECT s.id = (a.metadata->>'previous_subscription_id')::uuid
   FROM public.platform_subscriptions s
   CROSS JOIN LATERAL (
     SELECT metadata
     FROM public.authorization_audit_logs
     WHERE action_key='subscription_plan_version_migrated'
       AND organization_id='10000000-0000-4000-8000-000000000001'
       AND metadata->>'rollout_key'='20260925000140'
     ORDER BY occurred_at DESC LIMIT 1
   ) a
   WHERE s.organization_id='10000000-0000-4000-8000-000000000001'
     AND s.is_current),
  'Rollback restores the prior OnePilot Demo subscription row'
);
SELECT public.test_assert(
  (SELECT c.plan_version_id = s.plan_version_id
   FROM public.organization_admin_capacity c
   JOIN public.platform_subscriptions s ON s.organization_id=c.organization_id AND s.is_current
   WHERE c.organization_id='10000000-0000-4000-8000-000000000001'),
  'Rollback restores capacity to the prior subscription version'
);
SELECT public.test_assert(
  (SELECT count(*)=1 FROM public.authorization_audit_logs
   WHERE action_key='pricing_forward_fix_rolled_back'
     AND metadata->>'rollout_key'='20260925000140'),
  'Rollback is audited exactly once'
);

SELECT 'ADMIN_PRICING_EXPERIENCE_ROLLBACK_PASS';
