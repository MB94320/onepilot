-- ONEPILOT V17 Admin Golden Closure: approved remote role-simulation RPC foundation.
-- Scope: server-controlled, reversible, short-lived role simulation for active Platform Superadmins.
BEGIN;

CREATE TABLE public.platform_role_simulation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  superadmin_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  simulated_role text NOT NULL CHECK (simulated_role IN (
    'admin', 'direction', 'project_director', 'project_manager', 'manager', 'rh',
    'member', 'reader', 'external_client', 'external_supplier'
  )),
  token_hash bytea NOT NULL UNIQUE,
  started_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  expires_at timestamptz NOT NULL,
  stopped_at timestamptz,
  created_ip inet,
  CHECK (expires_at > started_at)
);

CREATE INDEX platform_role_simulation_active_idx
  ON public.platform_role_simulation_sessions (superadmin_user_id, expires_at DESC)
  WHERE stopped_at IS NULL;

ALTER TABLE public.platform_role_simulation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_role_simulation_sessions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_role_simulation_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_role_simulation_sessions TO service_role;

CREATE FUNCTION public.start_platform_role_simulation(
  target_organization_id uuid,
  target_role text
)
RETURNS TABLE (session_id uuid, session_token text, expires_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
SET row_security = off
AS $function$
DECLARE
  actor uuid := auth.uid();
  normalized_role text := lower(btrim(target_role));
  raw_token text := encode(gen_random_bytes(32), 'hex');
  created_session public.platform_role_simulation_sessions%ROWTYPE;
BEGIN
  IF actor IS NULL OR NOT public.is_platform_superadmin() THEN
    RAISE EXCEPTION 'PLATFORM_SUPERADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = target_organization_id) THEN
    RAISE EXCEPTION 'ORGANIZATION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF normalized_role <> ALL (ARRAY[
    'admin', 'direction', 'project_director', 'project_manager', 'manager', 'rh',
    'member', 'reader', 'external_client', 'external_supplier'
  ]) THEN
    RAISE EXCEPTION 'INVALID_SIMULATED_ROLE' USING ERRCODE = '22023';
  END IF;

  UPDATE public.platform_role_simulation_sessions
  SET stopped_at = statement_timestamp()
  WHERE superadmin_user_id = actor AND stopped_at IS NULL;

  INSERT INTO public.platform_role_simulation_sessions (
    superadmin_user_id, organization_id, simulated_role, token_hash, expires_at
  ) VALUES (
    actor, target_organization_id, normalized_role,
    digest(raw_token, 'sha256'), statement_timestamp() + interval '1 hour'
  ) RETURNING * INTO created_session;

  INSERT INTO public.authorization_audit_logs (
    user_id, organization_id, module_key, submodule_key, action_key,
    decision, reason, decision_source, metadata
  ) VALUES (
    actor, target_organization_id, 'workspace', 'role simulation', 'admin',
    'allow', 'ROLE_SIMULATION_STARTED', 'role_simulation',
    jsonb_build_object('session_id', created_session.id, 'simulated_role', normalized_role)
  );

  RETURN QUERY SELECT created_session.id, raw_token, created_session.expires_at;
END
$function$;

CREATE FUNCTION public.resolve_platform_role_simulation(session_token text)
RETURNS TABLE (session_id uuid, organization_id uuid, simulated_role text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
SET row_security = off
AS $function$
  SELECT session.id, session.organization_id, session.simulated_role, session.expires_at
  FROM public.platform_role_simulation_sessions AS session
  WHERE auth.uid() IS NOT NULL
    AND public.is_platform_superadmin()
    AND session.superadmin_user_id = auth.uid()
    AND session.token_hash = digest(session_token, 'sha256')
    AND session.stopped_at IS NULL
    AND session.expires_at > statement_timestamp()
  LIMIT 1
$function$;

CREATE FUNCTION public.stop_platform_role_simulation(session_token text)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
SET row_security = off
AS $function$
DECLARE
  stopped_session public.platform_role_simulation_sessions%ROWTYPE;
BEGIN
  UPDATE public.platform_role_simulation_sessions
  SET stopped_at = statement_timestamp()
  WHERE auth.uid() IS NOT NULL
    AND superadmin_user_id = auth.uid()
    AND token_hash = digest(session_token, 'sha256')
    AND stopped_at IS NULL
  RETURNING * INTO stopped_session;
  IF stopped_session.id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.authorization_audit_logs (
    user_id, organization_id, module_key, submodule_key, action_key,
    decision, reason, decision_source, metadata
  ) VALUES (
    auth.uid(), stopped_session.organization_id, 'workspace', 'role simulation', 'admin',
    'allow', 'ROLE_SIMULATION_STOPPED', 'role_simulation',
    jsonb_build_object('session_id', stopped_session.id, 'simulated_role', stopped_session.simulated_role)
  );
  RETURN true;
END
$function$;

REVOKE ALL ON FUNCTION public.start_platform_role_simulation(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resolve_platform_role_simulation(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.stop_platform_role_simulation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_platform_role_simulation(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_platform_role_simulation(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.stop_platform_role_simulation(text) TO authenticated, service_role;

COMMIT;
