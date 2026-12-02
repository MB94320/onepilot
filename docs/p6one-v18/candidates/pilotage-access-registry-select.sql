-- Local DEMO candidate for independent review. This adds one SELECT policy
-- and a private boolean session verifier using the canonical active-session guard.
BEGIN;

SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF NOT EXISTS (
   SELECT FROM pg_catalog.pg_class t
   WHERE t.oid = 'public.platform_access_grants'::regclass
     AND t.relrowsecurity
 ) OR NOT pg_catalog.has_table_privilege('authenticated', 'public.platform_access_grants', 'SELECT')
   OR pg_catalog.to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 THEN RAISE EXCEPTION 'PILOTAGE_ACCESS_REGISTRY_PREREQUISITES';
 END IF;
END
$preflight$;

CREATE SCHEMA p6one_pilotage_access_registry;
REVOKE ALL ON SCHEMA p6one_pilotage_access_registry FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_pilotage_access_registry TO authenticated;

CREATE FUNCTION p6one_pilotage_access_registry.active_aal2()
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $verify$
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
   RETURN false;
 END IF;
 RETURN p6one_session_read.require_active(true) IS NOT NULL;
EXCEPTION WHEN insufficient_privilege THEN
 RETURN false;
END
$verify$;
REVOKE ALL ON FUNCTION p6one_pilotage_access_registry.active_aal2()
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_pilotage_access_registry.active_aal2() TO authenticated;

CREATE POLICY p6one_pilotage_access_registry_select ON public.platform_access_grants
 FOR SELECT TO authenticated
 USING (
  module_key = 'pilotage'
  AND (SELECT p6one_pilotage_access_registry.active_aal2())
  AND public.current_organization_role(organization_id) IS NOT NULL
  AND public.p6one_authorize(organization_id, 'pilotage', 'READ')
  AND (
    (
      public.current_organization_role(organization_id) IN ('tenant_owner','tenant_admin')
      AND public.p6one_authorize(organization_id, 'admin', 'ADMIN')
    )
    OR (
      (user_id = (SELECT auth.uid()) OR employee_id = public.current_hr_employee_id(organization_id))
      AND (
        coalesce(cardinality(submodule_keys),0) = 0
        OR EXISTS (
          SELECT FROM unnest(submodule_keys) AS submodule(key)
          WHERE lower(btrim(submodule.key)) = 'accès & partage'
        )
      )
    )
  )
 );
COMMENT ON POLICY p6one_pilotage_access_registry_select ON public.platform_access_grants
 IS 'Pilotage registry only. Active AAL2 membership, canonical module READ and administrator authority or own exact grant.';
COMMIT;
