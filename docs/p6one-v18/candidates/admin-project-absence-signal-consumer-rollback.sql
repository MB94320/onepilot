BEGIN;
SET LOCAL search_path=pg_catalog;
DROP FUNCTION public.p6one_project_absence_signal(uuid,uuid,date);
NOTIFY pgrst,'reload schema';
COMMIT;
