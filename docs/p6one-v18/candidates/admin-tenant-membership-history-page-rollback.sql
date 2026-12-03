BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_admin_membership_history_page(uuid,uuid,timestamptz,bigint);
DROP FUNCTION p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint);
NOTIFY pgrst,'reload schema';
COMMIT;
