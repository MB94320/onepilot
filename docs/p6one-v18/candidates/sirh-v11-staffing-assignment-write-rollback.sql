BEGIN;
DO $precondition$
BEGIN
 IF current_setting('p6one.rh_staffing_write_target',true) IS DISTINCT FROM current_database()
 THEN RAISE EXCEPTION 'SIRH_STAFFING_WRITE_ROLLBACK_TARGET'; END IF;
END
$precondition$;
DROP FUNCTION public.p6one_hr_staffing_assignment_write(uuid,uuid,timestamptz,jsonb);
NOTIFY pgrst,'reload schema';
COMMIT;
