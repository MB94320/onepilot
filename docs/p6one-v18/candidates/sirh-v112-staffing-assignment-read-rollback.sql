BEGIN;
DROP FUNCTION public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date);
NOTIFY pgrst,'reload schema';
COMMIT;
