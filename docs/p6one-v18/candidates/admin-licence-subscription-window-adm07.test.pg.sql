-- Included while the real ADM-07 beneficiary holds an active Finance project role.
RESET ROLE;
ALTER TABLE public.platform_subscriptions
  ADD COLUMN starts_at timestamptz NOT NULL DEFAULT '2000-01-01',
  ADD COLUMN ends_at timestamptz;
INSERT INTO public.platform_plan_versions(id,version)
  VALUES ('40000000-0000-4000-8000-000000000001',3);
\ir founder-v52-internal-feature-catalog.sql
\ir admin-licence-subscription-window.sql

UPDATE public.platform_subscriptions SET status='trialing',
  starts_at=statement_timestamp()-interval '1 day', ends_at=statement_timestamp()+interval '1 day'
WHERE organization_id=:'org' AND is_current;
SET ROLE authenticated;
SELECT public.assert_case(
  public.p6one_authorization_decision(:'org','finance','READ','project',:'role_project')->>'source'='additional_project_role'
  AND p6one_commercial.feature_entitled(:'org','module.finance')
  AND EXISTS (SELECT FROM public.fixture_finance_event WHERE id=51)
  AND NOT public.p6one_authorize(:'org','finance','READ','tenant',NULL)
  AND NOT public.p6one_authorize(:'org','finance','APPROVE','project',:'role_project')
  AND NOT public.p6one_authorize(:'org','finance','READ','project',:'cross_project'),
  'ADM18 current trial preserves only the permissions conferred by the active scoped role');

RESET ROLE;
UPDATE public.platform_subscriptions SET ends_at=statement_timestamp()-interval '1 second'
WHERE organization_id=:'org' AND is_current;
SET ROLE authenticated;
SELECT public.assert_case(
  public.p6one_authorization_decision(:'org','finance','READ','project',:'role_project')->>'code'='ENTITLEMENT_DENIED'
  AND NOT p6one_commercial.feature_entitled(:'org','module.finance')
  AND NOT EXISTS (SELECT FROM public.fixture_finance_event WHERE id=51)
  AND NOT EXISTS (SELECT FROM public.fixture_project_visible WHERE id=51),
  'ADM18 expired trial closes effective roles, the feature check and both RLS readers');

RESET ROLE;
UPDATE public.platform_subscriptions SET status='active', ends_at=statement_timestamp()
WHERE organization_id=:'org' AND is_current;
SET ROLE authenticated;
SELECT public.assert_case(
  NOT public.p6one_authorize(:'org','finance','READ','project',:'role_project')
  AND NOT p6one_commercial.feature_entitled(:'org','module.finance'),
  'ADM18 expiry remains exclusive for an active-status subscription');

RESET ROLE;
\ir admin-licence-subscription-window-rollback.sql
SET ROLE authenticated;
SELECT public.assert_case(
  public.p6one_authorization_decision(:'org','finance','READ','project',:'role_project')->>'source'='additional_project_role'
  AND p6one_commercial.feature_entitled(:'org','module.finance')
  AND EXISTS (SELECT FROM public.fixture_finance_event WHERE id=51),
  'ADM18 reverse order restores the exact ADM-07 resolver and prior behaviour');
RESET ROLE;
\ir founder-v52-internal-feature-catalog-rollback.sql
SET ROLE authenticated;
\echo ADM18_ADM07_REAL_CHAIN_PASS
