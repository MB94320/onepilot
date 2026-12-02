BEGIN;
DROP POLICY IF EXISTS p6one_pilotage_access_registry_select ON public.platform_access_grants;
DROP FUNCTION IF EXISTS p6one_pilotage_access_registry.active_aal2();
DROP SCHEMA IF EXISTS p6one_pilotage_access_registry;
COMMIT;
