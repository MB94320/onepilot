BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_platform_audit(integer);
DROP FUNCTION p6one_admin_platform_audit.read_page(integer);
DROP SCHEMA p6one_admin_platform_audit;
NOTIFY pgrst,'reload schema';
COMMIT;
