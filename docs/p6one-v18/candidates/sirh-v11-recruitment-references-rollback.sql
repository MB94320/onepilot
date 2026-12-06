BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6one_hr_recruitment_references(uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
