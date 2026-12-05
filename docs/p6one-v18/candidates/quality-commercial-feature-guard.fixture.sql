-- Isolated qualification baseline. Definitions from P6ONE V18 Lot 5 subscription candidate.
CREATE FUNCTION p6one_commercial.feature_authorized(p_org uuid,p_key text,p_permission text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,p6one_commercial SET row_security=off AS $$
 SELECT coalesce((SELECT f.availability='AVAILABLE' AND public.p6one_authorize(p_org,r.module_key,p_permission) AND p6one_commercial.feature_entitled(p_org,f.entitlement_key) FROM p6one_commercial.feature_catalog f JOIN public.canonical_entitlement_registry r ON r.entitlement_key=f.entitlement_key WHERE f.feature_key=p_key),false);
$$;
CREATE FUNCTION public.p6_feature_authorized(p_tenant uuid,p_feature text,p_permission text DEFAULT 'READ') RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,p6one_commercial AS $$ SELECT p6one_commercial.feature_authorized(p_tenant,p_feature,p_permission); $$;
ALTER FUNCTION public.p6_feature_authorized(uuid,text,text) SECURITY DEFINER;
