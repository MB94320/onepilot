BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DROP FUNCTION public.p6_admin_feature_catalog();
DROP FUNCTION p6one_admin_feature_catalog.read_catalog();
DROP SCHEMA p6one_admin_feature_catalog;

NOTIFY pgrst,'reload schema';
COMMIT;
