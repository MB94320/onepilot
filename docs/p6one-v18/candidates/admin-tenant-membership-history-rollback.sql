-- Remove only the new audit reader. Preserve the underlying journal and lifecycle commands.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_membership_history(uuid,uuid);
DROP FUNCTION p6one_admin_membership.read_history(uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
