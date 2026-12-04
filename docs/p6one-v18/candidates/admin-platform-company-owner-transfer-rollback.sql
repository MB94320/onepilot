-- Remove the commands. Preserve recorded company ownership, memberships and audit history.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_transfer_company_owner(uuid,uuid,uuid,text,uuid);
DROP FUNCTION public.p6_admin_company_owner_options(uuid,uuid);
DROP FUNCTION p6one_admin_company_owner.transfer(uuid,uuid,uuid,text,uuid);
DROP FUNCTION p6one_admin_company_owner.read_options(uuid,uuid);
DROP FUNCTION p6one_admin_company_owner.eligible_membership(uuid,uuid,text,timestamptz);
DROP FUNCTION p6one_admin_company_owner.require_company(uuid);
DROP SCHEMA p6one_admin_company_owner;
NOTIFY pgrst,'reload schema';
COMMIT;
