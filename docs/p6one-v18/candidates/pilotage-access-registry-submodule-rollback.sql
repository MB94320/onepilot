BEGIN;
DROP POLICY IF EXISTS p6one_pilotage_access_registry_delegation_select ON public.platform_access_grants;
DROP FUNCTION IF EXISTS public.p6_pilotage_access_registry_delegated(uuid);
DROP FUNCTION IF EXISTS p6one_pilotage_access_registry.delegated_view(uuid);
COMMIT;
