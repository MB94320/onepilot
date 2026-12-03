BEGIN;
DROP FUNCTION public.p6_scoped_navigation(uuid) RESTRICT;
NOTIFY pgrst,'reload schema';
COMMIT;
