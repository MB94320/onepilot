BEGIN;
DO $precondition$
BEGIN
 IF current_setting('p6one.rh_capacity_target',true) IS DISTINCT FROM current_database() THEN
  RAISE EXCEPTION 'RH_CAPACITY_EXPLICIT_TARGET_REQUIRED';
 END IF;
END
$precondition$;
DROP FUNCTION public.p6one_hr_staffing_contract_inputs(uuid,uuid[],date,date);
DROP FUNCTION p6one_project_capacity_private.staffing_pattern_input(jsonb);
NOTIFY pgrst,'reload schema';
COMMIT;
