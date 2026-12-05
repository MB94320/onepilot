BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_receive_demo_provider_subscription(text,text);
NOTIFY pgrst,'reload schema';
COMMIT;
