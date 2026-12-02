-- Local DEMO candidate. Apply only after pilotage-access-registry-select.sql.
-- This capability covers consultation of Accès & partage. It grants no
-- organisation-wide Pilotage READ, and no SHARE or management capability.
BEGIN;

SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('p6one_pilotage_access_registry.active_aal2()') IS NULL
   OR pg_catalog.to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL
   OR NOT EXISTS (
     SELECT FROM pg_catalog.pg_class t
     WHERE t.oid = 'public.platform_access_grants'::regclass
       AND t.relrowsecurity AND NOT t.relforcerowsecurity
       AND t.relowner = pg_catalog.to_regrole(current_user)
   )
 THEN RAISE EXCEPTION 'PILOTAGE_SUBMODULE_PREREQUISITES';
 END IF;
END
$preflight$;

CREATE FUNCTION p6one_pilotage_access_registry.delegated_view(p_organization_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $authorize$
DECLARE
 v_actor uuid := auth.uid();
 v_employee uuid;
 v_now timestamptz := statement_timestamp();
 v_submodule constant text := 'accès & partage';
 v_allowed boolean;
 v_denied boolean;
BEGIN
 IF p_organization_id IS NULL OR v_actor IS NULL
   OR NOT p6one_pilotage_access_registry.active_aal2()
   OR NOT EXISTS (
     SELECT FROM public.organization_members m
     WHERE m.organization_id = p_organization_id AND m.user_id = v_actor
       AND m.status = 'active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
       AND m.starts_at <= v_now AND (m.ends_at IS NULL OR m.ends_at > v_now)
       AND lower(btrim(m.role::text)) IN ('owner','admin','direction','manager','member','user','external')
   )
   OR NOT p6one_commercial.feature_entitled(p_organization_id,'module.pilotage')
 THEN RETURN false; END IF;

 -- The module role resolver returns ROLE_DENIED before examining grants.
 -- Preserve tenant READ denies even when the actor has no module role.
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id = p_organization_id AND g.user_id = v_actor
     AND g.module_key = 'pilotage' AND g.permission_key = 'READ'
     AND g.scope_key = 'tenant' AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)
     AND g.effect = 'deny' AND g.revoked_at IS NULL
     AND g.starts_at <= v_now AND (g.ends_at IS NULL OR g.ends_at > v_now)
 ) THEN RETURN false; END IF;

 v_employee := public.current_hr_employee_id(p_organization_id);
 WITH active AS (
  SELECT g.effect,
    EXISTS (SELECT FROM unnest(g.submodule_keys) AS submodule(key)
      WHERE lower(btrim(submodule.key)) = v_submodule) AS exact,
    coalesce(cardinality(g.submodule_keys),0) = 0 AS all_submodules,
    coalesce(cardinality(g.action_keys),0) = 0 AS all_actions,
    EXISTS (SELECT FROM unnest(g.action_keys) AS action(key)
      WHERE lower(btrim(action.key)) = 'view') AS has_view,
    matrix.matches,
    CASE WHEN matrix.matches = 0 THEN lower(btrim(g.access_level))
         ELSE coalesce(matrix.level,lower(btrim(g.access_level))) END AS access_level
  FROM public.platform_access_grants g
  CROSS JOIN LATERAL (
    SELECT count(*) AS matches,
      min(lower(btrim(CASE jsonb_typeof(entry.value)
        WHEN 'string' THEN entry.value #>> '{}'
        WHEN 'object' THEN entry.value ->> 'level'
      END))) AS level
    FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix) = 'object'
      THEN g.permission_matrix ELSE '{}'::jsonb END) AS entry(key,value)
    WHERE lower(btrim(entry.key)) = v_submodule
  ) matrix
  WHERE g.organization_id = p_organization_id
   AND (g.user_id = v_actor OR g.employee_id = v_employee)
   AND g.module_key = 'pilotage' AND g.status = 'active'
   AND g.archived_at IS NULL AND g.suspended_at IS NULL
   AND (g.starts_at IS NULL OR g.starts_at <= v_now)
   AND (g.ends_at IS NULL OR g.ends_at > v_now)
 )
 SELECT coalesce(bool_or(effect='allow' AND exact AND matches <= 1
     AND (all_actions OR has_view) AND access_level IN ('view','edit','admin')),false),
   coalesce(bool_or(effect='deny' AND (exact OR all_submodules)
     AND (has_view OR all_actions AND (matches > 1 OR access_level IN ('view','edit','admin')))),false)
 INTO v_allowed,v_denied FROM active;

 RETURN v_allowed AND NOT v_denied;
END
$authorize$;
REVOKE ALL ON FUNCTION p6one_pilotage_access_registry.delegated_view(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_pilotage_access_registry.delegated_view(uuid) TO authenticated;

CREATE FUNCTION public.p6_pilotage_access_registry_delegated(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql SECURITY INVOKER STABLE
SET search_path = pg_catalog
AS $capability$
 SELECT p6one_pilotage_access_registry.delegated_view(p_organization_id)
$capability$;
REVOKE ALL ON FUNCTION public.p6_pilotage_access_registry_delegated(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_pilotage_access_registry_delegated(uuid) TO authenticated;

CREATE POLICY p6one_pilotage_access_registry_delegation_select ON public.platform_access_grants
 FOR SELECT TO authenticated
 USING (
  module_key = 'pilotage'
  AND (user_id = (SELECT auth.uid()) OR employee_id = public.current_hr_employee_id(organization_id))
  AND EXISTS (
    SELECT FROM unnest(submodule_keys) AS submodule(key)
    WHERE lower(btrim(submodule.key)) = 'accès & partage'
  )
  AND p6one_pilotage_access_registry.delegated_view(organization_id)
 );
COMMIT;
