BEGIN;
DROP FUNCTION IF EXISTS public.p6_admin_access_sources(uuid,uuid[]);
NOTIFY pgrst,'reload schema';
COMMIT;
