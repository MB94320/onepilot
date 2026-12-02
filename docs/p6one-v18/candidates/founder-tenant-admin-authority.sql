-- Independent DEMO review candidate. Checks verified tenant authority
-- for the already-authenticated platform administrator; no role is assigned.
BEGIN;

SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR pg_catalog.to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL
   OR NOT EXISTS (
     SELECT FROM pg_catalog.pg_class t
     WHERE t.oid = 'public.canonical_access_grants'::regclass
       AND t.relowner = pg_catalog.to_regrole(current_user) AND NOT t.relforcerowsecurity
   )
 THEN RAISE EXCEPTION 'FOUNDER_TENANT_ADMIN_AUTHORITY_PREREQUISITES';
 END IF;
END
$preflight$;

CREATE SCHEMA p6one_verified_tenant_admin;
REVOKE ALL ON SCHEMA p6one_verified_tenant_admin FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_verified_tenant_admin TO authenticated;

CREATE FUNCTION p6one_verified_tenant_admin.founder_role(p_organization_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $authority$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_role text;
BEGIN
 IF p_organization_id IS NULL OR v_actor IS NULL
   OR public.is_platform_superadmin() IS DISTINCT FROM true
   OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RETURN NULL; END IF;
 BEGIN
   IF p6one_session_read.require_active(true) IS NULL THEN RETURN NULL; END IF;
 EXCEPTION WHEN insufficient_privilege THEN
   RETURN NULL;
 END;

 -- current_organization_role gives platform Founder its platform role first.
 -- Tenant authority must instead come from this actor's actual target membership.
 SELECT CASE lower(btrim(m.role::text))
   WHEN 'owner' THEN 'tenant_owner'
   WHEN 'tenant_owner' THEN 'tenant_owner'
   WHEN 'admin' THEN 'tenant_admin'
   WHEN 'tenant_admin' THEN 'tenant_admin'
 END INTO STRICT v_role
 FROM public.organization_members m
 WHERE m.organization_id = p_organization_id AND m.user_id = v_actor
   AND m.status = 'active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at <= v_now AND (m.ends_at IS NULL OR m.ends_at > v_now);

 IF v_role IS NULL
   OR p6one_commercial.feature_entitled(p_organization_id,'module.admin') IS DISTINCT FROM true
   OR NOT EXISTS (
      SELECT FROM public.canonical_role_permissions p
      WHERE p.role_key = v_role AND p.module_key = 'admin' AND p.permission_key = 'ADMIN'
   )
   OR EXISTS (
      SELECT FROM public.canonical_access_grants g
      WHERE g.organization_id = p_organization_id AND g.user_id = v_actor
        AND g.module_key = 'admin' AND g.permission_key = 'ADMIN'
        AND g.scope_key = 'tenant' AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)
        AND g.effect = 'deny' AND g.revoked_at IS NULL
        AND g.starts_at <= v_now AND (g.ends_at IS NULL OR g.ends_at > v_now)
   )
 THEN RETURN NULL; END IF;

 RETURN v_role;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
 RETURN NULL;
END
$authority$;

REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.founder_role(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_verified_tenant_admin.founder_role(uuid) TO authenticated;

CREATE FUNCTION public.p6_admin_verified_tenant_role(p_organization_id uuid)
RETURNS text
LANGUAGE sql SECURITY INVOKER STABLE
SET search_path = pg_catalog
AS $role$
 SELECT p6one_verified_tenant_admin.founder_role(p_organization_id)
$role$;
REVOKE ALL ON FUNCTION public.p6_admin_verified_tenant_role(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_verified_tenant_role(uuid) TO authenticated;
COMMIT;
