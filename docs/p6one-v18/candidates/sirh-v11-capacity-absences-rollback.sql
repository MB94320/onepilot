BEGIN;
DO $target$
BEGIN
 IF current_setting('p6one.rh_capacity_absence_target',true) IS DISTINCT FROM current_database()
 THEN RAISE EXCEPTION 'RH_CAPACITY_ABSENCE_ROLLBACK_TARGET'; END IF;
END
$target$;
DROP FUNCTION public.p6one_hr_capacity_absences(uuid,uuid,date,date,uuid[]);
DROP FUNCTION p6one_hr_absence_access_private.capacity_absences(uuid,uuid,date,date,uuid[]);
NOTIFY pgrst,'reload schema';
COMMIT;
