BEGIN;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6_pilotage_access_registry_self_service(uuid,integer);
DROP FUNCTION p6one_pilotage_access_registry.read_own(uuid,integer);
DROP FUNCTION p6one_pilotage_access_registry.delegated_view(uuid);
DROP FUNCTION p6one_pilotage_access_registry.active_aal2();
DROP SCHEMA p6one_pilotage_access_registry;
NOTIFY pgrst,'reload schema';
COMMIT;
