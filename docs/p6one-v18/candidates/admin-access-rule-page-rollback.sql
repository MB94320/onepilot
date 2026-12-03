BEGIN;
SET LOCAL lock_timeout = '3s';
DROP FUNCTION public.p6_admin_access_rule_page(uuid,uuid,integer,timestamptz,uuid);
DROP INDEX public.p6_admin_access_rule_page_idx;
NOTIFY pgrst,'reload schema';
COMMIT;
