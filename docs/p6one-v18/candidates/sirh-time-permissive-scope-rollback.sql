BEGIN;
SET LOCAL lock_timeout='5s';
DROP POLICY rh_time_scoped_update_v112 ON public.hr_time_activity_entries;
DROP POLICY rh_time_self_insert_v112 ON public.hr_time_activity_entries;
DROP POLICY rh_time_scoped_select_v112 ON public.hr_time_activity_entries;
COMMIT;
