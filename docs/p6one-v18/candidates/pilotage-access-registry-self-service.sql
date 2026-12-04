-- Read-only replacement for the unpublished Pilotage SELECT and submodule candidates.
-- Uses the existing active-session guard. Never exposes raw access-grant rows.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regnamespace('p6one_pilotage_access_registry') IS NOT NULL
 OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL
 OR to_regprocedure('public.current_hr_employee_id(uuid)') IS NULL
 OR to_regprocedure('public.p6_pilotage_access_registry_self_service(uuid,integer)') IS NOT NULL
 OR NOT EXISTS (
   SELECT FROM pg_class WHERE oid='public.platform_access_grants'::regclass
    AND relrowsecurity AND NOT relforcerowsecurity AND relowner=to_regrole(current_user)
 )
 THEN RAISE EXCEPTION 'PILOTAGE_SELF_SERVICE_PREREQUISITES'; END IF;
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
 -- Preserve tenant and exact READ denies even when the actor has no module role.
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id = p_organization_id AND g.user_id = v_actor
     AND g.module_key = 'pilotage' AND g.permission_key = 'READ'
     AND g.scope_key IN ('tenant',v_submodule) AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)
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
   AND (g.user_id = v_actor OR (g.user_id IS NULL AND g.employee_id = v_employee))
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


CREATE FUNCTION p6one_pilotage_access_registry.read_own(p_tenant uuid,p_limit integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog SET row_security=off
AS $self$
DECLARE
 v_actor uuid := auth.uid();
 v_employee uuid;
 v_result jsonb;
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 0 AND 100 THEN
   RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';
 END IF;
 IF NOT p6one_pilotage_access_registry.delegated_view(p_tenant) THEN
   RAISE EXCEPTION 'ACCESS_REGISTRY_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_limit = 0 THEN
   RETURN jsonb_build_object('organization_id',p_tenant,'scope','own_pilotage_access','rules','[]'::jsonb,'complete',false);
 END IF;

 v_employee := public.current_hr_employee_id(p_tenant);
 WITH inspected AS MATERIALIZED (
  SELECT g.id, g.created_at, g.starts_at, g.ends_at, g.archived_at, g.effect,
    CASE WHEN g.suspended_at IS NOT NULL AND g.archived_at IS NULL THEN 'suspended' ELSE g.status::text END AS status
  FROM public.platform_access_grants g
  WHERE g.organization_id=p_tenant AND g.module_key='pilotage'
    AND (g.user_id=v_actor OR (g.user_id IS NULL AND g.employee_id=v_employee))
    AND EXISTS (SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))='accès & partage')
    AND (coalesce(cardinality(g.action_keys),0)=0
      OR EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k))='view'))
  ORDER BY g.created_at DESC,g.id LIMIT p_limit+1
 ), page AS MATERIALIZED (
  SELECT * FROM inspected ORDER BY created_at DESC,id LIMIT p_limit
 )
 SELECT jsonb_build_object(
   'organization_id',p_tenant,'scope','own_pilotage_access',
   'rules',coalesce((SELECT jsonb_agg(to_jsonb(g)-'created_at' ORDER BY g.created_at DESC,g.id) FROM page g),'[]'::jsonb),
   'complete',(SELECT count(*) FROM inspected)<=p_limit
 ) INTO v_result;
 RETURN v_result;
END
$self$;
REVOKE ALL ON FUNCTION p6one_pilotage_access_registry.read_own(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_pilotage_access_registry.read_own(uuid,integer) TO authenticated;

CREATE FUNCTION public.p6_pilotage_access_registry_self_service(p_tenant uuid,p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER STABLE
SET search_path = pg_catalog
AS $projection$
 SELECT p6one_pilotage_access_registry.read_own(p_tenant,p_limit)
$projection$;
REVOKE ALL ON FUNCTION public.p6_pilotage_access_registry_self_service(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_pilotage_access_registry_self_service(uuid,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
