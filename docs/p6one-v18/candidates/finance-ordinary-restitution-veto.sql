-- Local V4 candidate. The owner-only predicate supplies a veto, never an allow.
-- A trusted Finance reader must derive every scope/id pair from the selected records
-- and check READ, the exact submodule, tenant, plan and visible fields independently.
BEGIN;
SET LOCAL search_path = pg_catalog;

CREATE FUNCTION p6one_finance_period.ordinary_restitution_veto(
  p_tenant uuid, p_submodule text, p_objects jsonb
) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_employee uuid;
  v_now timestamptz := statement_timestamp();
BEGIN
  IF v_actor IS NULL OR p_tenant IS NULL
    OR public.is_organization_member(p_tenant) IS NOT TRUE THEN
    RAISE EXCEPTION 'FINANCE_RESTITUTION_SUBJECT_DENIED' USING ERRCODE = '42501';
  END IF;
  PERFORM p6one_session_read.require_active(true);

  IF p_submodule IS NULL OR p_submodule NOT IN (
    'finance.overview','finance.margins','finance.billing',
    'finance.cash','finance.collections','finance.expenses'
  ) OR jsonb_typeof(p_objects) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'FINANCE_RESTITUTION_SCOPE_INVALID' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_objects) = 0 OR EXISTS (
    SELECT FROM jsonb_array_elements(p_objects) AS object(entry)
    WHERE jsonb_typeof(object.entry) IS DISTINCT FROM 'object'
      OR coalesce(object.entry->>'scope', '') NOT IN ('project','contract','client','document','reporting')
      OR NOT coalesce(pg_input_is_valid(object.entry->>'id','uuid'), false)
      OR (object.entry->>'scope' = 'reporting' AND object.entry->>'id' <> p_tenant::text)
  ) THEN
    RAISE EXCEPTION 'FINANCE_RESTITUTION_OBJECTS_INVALID' USING ERRCODE = '22023';
  END IF;

  v_employee := public.current_hr_employee_id(p_tenant);

  RETURN EXISTS (
    SELECT FROM public.canonical_access_grants g
    WHERE g.organization_id = p_tenant AND g.user_id = v_actor
      AND g.module_key = 'finance' AND g.permission_key = 'EXPORT' AND g.effect = 'deny'
      AND g.revoked_at IS NULL AND (g.starts_at IS NULL OR g.starts_at <= v_now)
      AND (g.ends_at IS NULL OR g.ends_at > v_now)
      AND ((g.scope_key = 'tenant' AND g.scope_id IS NULL) OR EXISTS (
        SELECT FROM jsonb_array_elements(p_objects) AS object(entry)
        WHERE g.scope_key = object.entry->>'scope'
          AND (g.scope_id IS NULL OR g.scope_id = (object.entry->>'id')::uuid)
      ))
  ) OR EXISTS (
    SELECT FROM public.platform_access_grants g
    WHERE g.organization_id = p_tenant AND (g.user_id = v_actor OR g.employee_id = v_employee)
      AND g.module_key = 'finance' AND g.effect = 'deny' AND g.status = 'active'
      AND g.suspended_at IS NULL AND g.archived_at IS NULL
      AND (g.starts_at IS NULL OR g.starts_at <= v_now) AND (g.ends_at IS NULL OR g.ends_at > v_now)
      AND (coalesce(cardinality(g.submodule_keys),0) = 0 OR EXISTS (
        SELECT FROM unnest(g.submodule_keys) AS submodule(key) WHERE lower(btrim(key)) = p_submodule
      ))
      AND (coalesce(cardinality(g.action_keys),0) = 0 OR EXISTS (
        SELECT FROM unnest(g.action_keys) AS action(key) WHERE lower(btrim(key)) = 'export'
      ))
  );
END
$function$;
REVOKE ALL ON FUNCTION p6one_finance_period.ordinary_restitution_veto(uuid,text,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
