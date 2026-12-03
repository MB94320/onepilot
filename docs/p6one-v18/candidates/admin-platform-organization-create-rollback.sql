-- Withdraw the command. Created organizations, affiliations, and audit records remain.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_create_organization(uuid,text,text,uuid,text);
DROP FUNCTION p6one_admin_organization_create.create_company(uuid,text,text,uuid,text);
DROP SCHEMA p6one_admin_organization_create RESTRICT;
NOTIFY pgrst,'reload schema';
COMMIT;
