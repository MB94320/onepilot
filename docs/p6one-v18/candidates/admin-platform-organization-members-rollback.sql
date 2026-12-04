-- Remove the projection; the canonical read audit is retained.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_platform_organization_members(uuid,uuid);
DROP FUNCTION p6one_admin_organization_members.read_page(uuid,uuid);
DROP SCHEMA p6one_admin_organization_members;
NOTIFY pgrst,'reload schema';
COMMIT;
