-- Retire only the consultation overload. Orders, versions and grants are preserved.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_order_detail(uuid,uuid,integer,text);
DROP FUNCTION p6one_delivery.order_consultation(uuid,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
