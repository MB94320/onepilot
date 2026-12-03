-- Supabase DEMO candidate. Resolve published internal features via the canonical catalog.
-- The active Founder membership boundary and feature_authorized action check stay in place.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('p6one_commercial.feature_entitled(uuid,text)')))
      IS DISTINCT FROM '37d067dd1b20819ac54a249451dabefb'
    OR to_regprocedure('p6one_verified_tenant_admin.demo_business_role(uuid)') IS NULL
 THEN RAISE EXCEPTION 'V52_FOUNDER_ENTITLEMENT_BASELINE_MISMATCH'; END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION p6one_commercial.feature_entitled(p_org uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'p6one_commercial'
 SET row_security TO 'off'
AS $function$
 SELECT CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN
    p6one_verified_tenant_admin.demo_business_role(p_org) IS NOT NULL AND
    CASE WHEN left(p_key,7)='module.' THEN EXISTS (
      SELECT FROM public.canonical_module_registry m
      WHERE m.active AND m.module_key=substring(p_key from 8)
    ) ELSE EXISTS (
      SELECT FROM public.canonical_entitlement_registry e
      JOIN public.canonical_module_registry m ON m.module_key=e.module_key AND m.active
      JOIN p6one_commercial.feature_catalog f
        ON f.entitlement_key=e.entitlement_key AND f.availability='AVAILABLE'
      WHERE e.entitlement_key=p_key AND left(p_key,8)='feature.'
    ) END
 ELSE auth.uid() IS NOT NULL AND public.current_organization_role(p_org) IS NOT NULL AND EXISTS(
 SELECT 1 FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id WHERE s.organization_id=p_org AND s.is_current AND s.status IN ('active','trialing') AND (
 EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v.id AND e.entitlement_key=p_key AND e.enabled)
 OR (v.version<=2 AND p_key='feature.quality_advanced' AND EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v.id AND e.entitlement_key='module.quality' AND e.enabled)))) END;
$function$;

COMMIT;
