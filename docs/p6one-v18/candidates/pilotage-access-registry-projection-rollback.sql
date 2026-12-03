BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_pilotage_access_registry_projection(uuid,integer);
NOTIFY pgrst,'reload schema';
COMMIT;
