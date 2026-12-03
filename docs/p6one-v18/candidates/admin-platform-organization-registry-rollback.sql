-- Withdraw only the platform registry projection. No organization or affiliation is removed.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_platform_organization_registry(integer,text,text);
DROP FUNCTION p6one_admin_platform_organization_registry.read_page(integer,text,text);
DROP SCHEMA p6one_admin_platform_organization_registry RESTRICT;
NOTIFY pgrst,'reload schema';
COMMIT;
