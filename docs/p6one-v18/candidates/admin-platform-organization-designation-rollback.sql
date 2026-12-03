-- Withdraw the designation commands. Keep persisted names and their audit records.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_rename_organization(uuid,text,text,text);
DROP FUNCTION public.p6_admin_organization_designation(uuid);
DROP FUNCTION p6one_admin_organization_designation.rename_company(uuid,text,text,text);
DROP FUNCTION p6one_admin_organization_designation.read_name(uuid);
DROP FUNCTION p6one_admin_organization_designation.governed_company(uuid);
DROP FUNCTION p6one_admin_organization_designation.require_session();
DROP SCHEMA p6one_admin_organization_designation RESTRICT;
NOTIFY pgrst,'reload schema';
COMMIT;
