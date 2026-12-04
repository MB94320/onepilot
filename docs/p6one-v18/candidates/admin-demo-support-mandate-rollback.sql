-- Remove the mandate workflow without altering the immutable audit ledger.
BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_support_mandate(uuid,text);
DROP FUNCTION public.p6_admin_support_mandate_command(uuid,text,text,uuid,text);
DROP FUNCTION p6one_admin_support_mandate.read_mandate(uuid,text);
DROP FUNCTION p6one_admin_support_mandate.write_mandate(uuid,text,text,uuid,text);
DROP FUNCTION p6one_admin_support_mandate.snapshot(uuid,text);
DROP FUNCTION p6one_admin_support_mandate.require_party(uuid,text);
DROP SCHEMA p6one_admin_support_mandate;
DROP INDEX public.canonical_admin_support_mandate_lookup_idx;
NOTIFY pgrst,'reload schema';
COMMIT;
