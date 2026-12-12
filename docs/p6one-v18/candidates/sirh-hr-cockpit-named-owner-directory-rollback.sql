BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TEMP VIEW v112_hr_directory_expected AS
SELECT id, organization_id, employee_number, first_name, last_name, employment_status, is_active
FROM public.hr_employees
WHERE public.current_organization_role(organization_id) <> 'tenant_owner'
  OR id = public.current_hr_employee_id(organization_id)
  OR p6one_hr_cockpit_private.named_owner_can_read_directory(organization_id);

DO $preflight$
BEGIN
  IF current_user <> 'postgres' OR current_database() <> 'postgres'
    OR current_setting('p6one.demo360_target_project_ref', true) IS DISTINCT FROM 'rstazhtzkfftspusooqc'
    OR to_regprocedure('p6one_hr_cockpit_private.named_owner_can_read_directory(uuid)') IS NULL
    OR pg_get_viewdef('public.p6_hr_safe_directory'::regclass, true)
      IS DISTINCT FROM pg_get_viewdef('pg_temp.v112_hr_directory_expected'::regclass, true)
  THEN RAISE EXCEPTION 'V112_HR_COCKPIT_ROLLBACK_BASELINE_REQUIRED'; END IF;
END
$preflight$;
DROP VIEW pg_temp.v112_hr_directory_expected;

GRANT CREATE ON SCHEMA public TO p6one_hr_reporting_reader;
SET LOCAL ROLE p6one_hr_reporting_reader;

CREATE OR REPLACE VIEW public.p6_hr_safe_directory WITH (security_barrier=true) AS
SELECT id, organization_id, employee_number, first_name, last_name, employment_status, is_active
FROM public.hr_employees
WHERE public.current_organization_role(organization_id) <> 'tenant_owner'
  OR id = public.current_hr_employee_id(organization_id);

SET LOCAL ROLE postgres;
REVOKE CREATE ON SCHEMA public FROM p6one_hr_reporting_reader;
DROP FUNCTION p6one_hr_cockpit_private.named_owner_can_read_directory(uuid);
DROP SCHEMA p6one_hr_cockpit_private;
COMMIT;
