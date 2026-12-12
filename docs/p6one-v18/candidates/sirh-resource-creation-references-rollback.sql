BEGIN;
DROP FUNCTION public.p6one_hr_resource_creation_references(uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
