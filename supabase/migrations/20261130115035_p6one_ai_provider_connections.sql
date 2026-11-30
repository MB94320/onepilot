BEGIN;

CREATE SCHEMA IF NOT EXISTS p6one_pulse;
REVOKE ALL ON SCHEMA p6one_pulse FROM PUBLIC, anon, authenticated;

CREATE TABLE p6one_pulse.provider_connections (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  provider text NOT NULL CHECK (provider IN ('openai','anthropic','google')),
  model text NOT NULL CHECK (model ~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$'),
  account_label text NOT NULL CHECK (length(account_label) BETWEEN 1 AND 48),
  monthly_limit_cents integer NOT NULL CHECK (monthly_limit_cents BETWEEN 1 AND 10000000),
  credential_envelope text,
  revoked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (organization_id, provider),
  CHECK ((credential_envelope IS NULL) = (revoked_at IS NOT NULL)),
  CHECK (credential_envelope IS NULL OR (
    credential_envelope ~ '^v1[.][A-Za-z0-9_-]{16}[.][A-Za-z0-9_-]{22}[.][A-Za-z0-9_-]+$'
    AND length(split_part(credential_envelope,'.',4)) BETWEEN 16 AND 5462))
);

CREATE TABLE p6one_pulse.provider_connection_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  provider text NOT NULL CHECK (provider IN ('openai','anthropic','google')),
  actor_id uuid NOT NULL,
  session_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('save','save_credential','revoke')),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX provider_connection_events_recent
 ON p6one_pulse.provider_connection_events(organization_id, occurred_at DESC);

ALTER TABLE p6one_pulse.provider_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_pulse.provider_connection_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_pulse.provider_connections, p6one_pulse.provider_connection_events FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_pulse.connection_metadata(p6one_pulse.provider_connections)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('provider', ($1).provider, 'model', ($1).model, 'accountLabel', ($1).account_label,
   'monthlyLimitCents', ($1).monthly_limit_cents, 'currency', 'EUR',
   'status', CASE WHEN ($1).revoked_at IS NULL THEN 'configured' ELSE 'revoked' END, 'updatedAt', ($1).updated_at)
$$;
REVOKE ALL ON FUNCTION p6one_pulse.connection_metadata(p6one_pulse.provider_connections) FROM PUBLIC, anon, authenticated, service_role;

-- The routine holds the only table privileges used by this feature. It never returns an envelope.
CREATE FUNCTION p6one_pulse.manage_provider_connections(
  p_tenant uuid, p_action text, p_provider text, p_model text, p_account_label text,
  p_monthly_limit_cents integer, p_envelope text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  actor uuid := auth.uid();
  session_claim text := auth.jwt()->>'session_id';
  session_ref uuid;
  connection p6one_pulse.provider_connections%ROWTYPE;
BEGIN
  IF actor IS NULL OR coalesce(auth.jwt()->>'aal','') <> 'aal2' OR
    coalesce(session_claim,'') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' THEN
    RAISE EXCEPTION 'PULSE_PROVIDER_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  session_ref := session_claim::uuid;
  IF NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id=session_ref AND s.user_id=actor
      AND s.aal::text='aal2' AND (s.not_after IS NULL OR s.not_after>statement_timestamp()))
   OR NOT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_tenant
      AND m.user_id=actor AND lower(btrim(m.role)) IN ('owner','admin','tenant_owner','tenant_admin')
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp()))
   OR NOT coalesce(public.p6one_authorize(p_tenant,'admin','ADMIN'), false) THEN
    RAISE EXCEPTION 'PULSE_PROVIDER_FORBIDDEN' USING ERRCODE='42501';
  END IF;

  IF p_action='list' THEN
    RETURN coalesce((SELECT jsonb_agg(p6one_pulse.connection_metadata(c) ORDER BY c.provider)
      FROM p6one_pulse.provider_connections c WHERE c.organization_id=p_tenant), '[]'::jsonb);
  END IF;
  IF p_provider IS NULL OR p_provider NOT IN ('openai','anthropic','google') THEN
    RAISE EXCEPTION 'PULSE_PROVIDER_INVALID' USING ERRCODE='22023';
  END IF;

  IF p_action='save' THEN
    IF p_model IS NULL OR p_model !~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$' OR NOT (CASE p_provider
        WHEN 'openai' THEN p_model ~* '^(gpt-|chatgpt-|o[1-9](-|$))'
        WHEN 'anthropic' THEN p_model ~* '^claude-'
        WHEN 'google' THEN p_model ~* '^gemini-' END)
      OR p_account_label IS NULL OR length(p_account_label)>48
      OR p_account_label !~ '^[[:alnum:]._-]{1,24}( [[:alnum:]._-]{1,24})*$'
      OR p_account_label ~* '^(sk[-_]|aiza|key[-_]|bearer|eyj)'
      OR p_monthly_limit_cents IS NULL OR p_monthly_limit_cents NOT BETWEEN 1 AND 10000000
      OR (p_envelope IS NOT NULL AND (
        p_envelope !~ '^v1[.][A-Za-z0-9_-]{16}[.][A-Za-z0-9_-]{22}[.][A-Za-z0-9_-]+$'
        OR length(split_part(p_envelope,'.',4)) NOT BETWEEN 16 AND 5462)) THEN
      RAISE EXCEPTION 'PULSE_PROVIDER_INVALID' USING ERRCODE='22023';
    END IF;

    IF p_envelope IS NULL THEN
      UPDATE p6one_pulse.provider_connections SET
        model=p_model, account_label=p_account_label, monthly_limit_cents=p_monthly_limit_cents, updated_at=clock_timestamp()
      WHERE organization_id=p_tenant AND provider=p_provider AND revoked_at IS NULL RETURNING * INTO connection;
      IF NOT FOUND THEN RAISE EXCEPTION 'PULSE_PROVIDER_KEY_REQUIRED' USING ERRCODE='P0002'; END IF;
    ELSE
      INSERT INTO p6one_pulse.provider_connections AS c
        (organization_id,provider,model,account_label,monthly_limit_cents,credential_envelope)
      VALUES (p_tenant,p_provider,p_model,p_account_label,p_monthly_limit_cents,p_envelope)
      ON CONFLICT (organization_id,provider) DO UPDATE SET
        model=excluded.model,account_label=excluded.account_label,monthly_limit_cents=excluded.monthly_limit_cents,
        credential_envelope=excluded.credential_envelope,revoked_at=NULL,updated_at=clock_timestamp()
      RETURNING * INTO connection;
    END IF;
  ELSIF p_action='revoke' THEN
    UPDATE p6one_pulse.provider_connections SET credential_envelope=NULL, revoked_at=clock_timestamp(), updated_at=clock_timestamp()
     WHERE organization_id=p_tenant AND provider=p_provider AND revoked_at IS NULL RETURNING * INTO connection;
    IF NOT FOUND THEN
      SELECT * INTO connection FROM p6one_pulse.provider_connections WHERE organization_id=p_tenant AND provider=p_provider;
      IF NOT FOUND THEN RAISE EXCEPTION 'PULSE_PROVIDER_NOT_CONFIGURED' USING ERRCODE='P0002'; END IF;
      RETURN p6one_pulse.connection_metadata(connection);
    END IF;
  ELSE
    RAISE EXCEPTION 'PULSE_PROVIDER_INVALID' USING ERRCODE='22023';
  END IF;

  INSERT INTO p6one_pulse.provider_connection_events(organization_id,provider,actor_id,session_id,action)
  VALUES (p_tenant,p_provider,actor,session_ref,
    CASE WHEN p_action='save' AND p_envelope IS NOT NULL THEN 'save_credential' ELSE p_action END);
  RETURN p6one_pulse.connection_metadata(connection);
END $$;
REVOKE ALL ON FUNCTION p6one_pulse.manage_provider_connections(uuid,text,text,text,text,integer,text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.p6_pulse_provider_connections(
  p_tenant uuid, p_action text, p_provider text DEFAULT NULL, p_model text DEFAULT NULL,
  p_account_label text DEFAULT NULL, p_monthly_limit_cents integer DEFAULT NULL, p_envelope text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT p6one_pulse.manage_provider_connections($1,$2,$3,$4,$5,$6,$7)
$$;
REVOKE ALL ON FUNCTION public.p6_pulse_provider_connections(uuid,text,text,text,text,integer,text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.p6_pulse_provider_connections(uuid,text,text,text,text,integer,text) TO authenticated;
GRANT USAGE ON SCHEMA p6one_pulse TO authenticated;
GRANT EXECUTE ON FUNCTION p6one_pulse.manage_provider_connections(uuid,text,text,text,text,integer,text) TO authenticated;

COMMIT;
