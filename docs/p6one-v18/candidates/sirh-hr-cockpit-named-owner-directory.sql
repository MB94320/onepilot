BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TEMP VIEW v112_hr_directory_expected AS
SELECT id, organization_id, employee_number, first_name, last_name, employment_status, is_active
FROM public.hr_employees
WHERE public.current_organization_role(organization_id) <> 'tenant_owner'
  OR id = public.current_hr_employee_id(organization_id);

DO $preflight$
DECLARE view_sql text;
BEGIN
  IF current_user <> 'postgres' OR current_database() <> 'postgres'
    OR current_setting('p6one.demo360_target_project_ref', true) IS DISTINCT FROM 'rstazhtzkfftspusooqc'
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR to_regclass('public.p6_hr_safe_directory') IS NULL
    OR to_regnamespace('p6one_hr_cockpit_private') IS NOT NULL
  THEN RAISE EXCEPTION 'V112_HR_COCKPIT_BASELINE_REQUIRED'; END IF;

  SELECT pg_get_viewdef(c.oid, true) INTO view_sql
  FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner
  WHERE c.oid = 'public.p6_hr_safe_directory'::regclass
    AND r.rolname = 'p6one_hr_reporting_reader' AND c.reloptions @> ARRAY['security_barrier=true'];
  IF view_sql IS DISTINCT FROM pg_get_viewdef('pg_temp.v112_hr_directory_expected'::regclass, true)
  THEN RAISE EXCEPTION 'V112_HR_COCKPIT_DIRECTORY_CHANGED'; END IF;
END
$preflight$;
DROP VIEW pg_temp.v112_hr_directory_expected;

CREATE SCHEMA p6one_hr_cockpit_private;
REVOKE ALL ON SCHEMA p6one_hr_cockpit_private FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_hr_cockpit_private.named_owner_can_read_directory(p_organization_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE actor uuid := auth.uid();
BEGIN
  IF p_organization_id IS NULL OR actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR public.current_organization_role(p_organization_id) IS DISTINCT FROM 'tenant_owner'
  THEN RETURN false; END IF;

  RETURN p6one_session_read.require_active(true) IS NOT NULL
    AND public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS TRUE
    AND public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS TRUE
    AND public.p6one_authorize(p_organization_id,'resources','READ','reporting',p_organization_id) IS TRUE
    AND EXISTS (
      SELECT FROM public.canonical_access_grants g
      WHERE (g.organization_id,g.user_id,g.module_key,g.permission_key,g.scope_key,g.scope_id,g.effect)
        = (p_organization_id,actor,'resources','READ','reporting',p_organization_id,'allow')
        AND g.revoked_at IS NULL AND g.starts_at <= statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp())
    );
END
$function$;

REVOKE ALL ON FUNCTION p6one_hr_cockpit_private.named_owner_can_read_directory(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_hr_cockpit_private TO p6one_hr_reporting_reader;
-- View callers need EXECUTE for the stored expression. Only the view owner needs schema USAGE.
GRANT EXECUTE ON FUNCTION p6one_hr_cockpit_private.named_owner_can_read_directory(uuid) TO p6one_hr_reporting_reader, authenticated;

GRANT CREATE ON SCHEMA public TO p6one_hr_reporting_reader;
SET LOCAL ROLE p6one_hr_reporting_reader;

CREATE OR REPLACE VIEW public.p6_hr_safe_directory WITH (security_barrier=true) AS
SELECT id, organization_id, employee_number, first_name, last_name, employment_status, is_active
FROM public.hr_employees
WHERE public.current_organization_role(organization_id) <> 'tenant_owner'
  OR id = public.current_hr_employee_id(organization_id)
  OR p6one_hr_cockpit_private.named_owner_can_read_directory(organization_id);

SET LOCAL ROLE postgres;
REVOKE CREATE ON SCHEMA public FROM p6one_hr_reporting_reader;
COMMIT;
