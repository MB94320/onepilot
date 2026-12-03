-- Disable the command. Recorded canonical grants and immutable audit remain in force.
BEGIN;
SET LOCAL lock_timeout = '3s';
DROP FUNCTION public.p6_admin_access_delegation(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz);
DROP FUNCTION public.p6_admin_access_delegation_options(uuid);
DROP FUNCTION public.p6_admin_access_delegation_managed(uuid,uuid);
DROP FUNCTION public.p6_admin_access_delegation_read(uuid,uuid);
DROP FUNCTION p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz);
DROP FUNCTION p6one_admin_access_delegation.options(uuid);
DROP FUNCTION p6one_admin_access_delegation.managed(uuid,uuid);
DROP FUNCTION p6one_admin_access_delegation.read_grant(uuid,uuid);
DROP FUNCTION p6one_admin_access_delegation.require_admin(uuid);
DROP FUNCTION p6one_admin_access_delegation.supported(text,text,text);
DROP FUNCTION p6one_admin_access_delegation.provenance(uuid,uuid);
DROP SCHEMA p6one_admin_access_delegation;
DROP INDEX public.canonical_admin_access_delegation_provenance_idx;
NOTIFY pgrst,'reload schema';
COMMIT;
