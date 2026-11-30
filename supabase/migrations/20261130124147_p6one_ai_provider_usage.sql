BEGIN;

ALTER TABLE p6one_pulse.provider_connections ADD COLUMN disabled_at timestamptz;

CREATE OR REPLACE FUNCTION p6one_pulse.connection_metadata(p6one_pulse.provider_connections)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('provider', ($1).provider, 'model', ($1).model, 'accountLabel', ($1).account_label,
   'monthlyLimitCents', ($1).monthly_limit_cents, 'currency', 'EUR',
   'status', CASE WHEN ($1).revoked_at IS NOT NULL THEN 'revoked'
      WHEN ($1).disabled_at IS NOT NULL THEN 'disabled' ELSE 'configured' END, 'updatedAt', ($1).updated_at)
$$;

CREATE TABLE p6one_pulse.provider_usage (
  organization_id uuid NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  request_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  session_id uuid NOT NULL,
  period_start date NOT NULL,
  reserved_micros bigint NOT NULL CHECK (reserved_micros BETWEEN 1 AND 100000000000),
  actual_micros bigint CHECK (actual_micros BETWEEN 0 AND 100000000000),
  input_tokens integer CHECK (input_tokens >= 0),
  output_tokens integer CHECK (output_tokens >= 0),
  status text NOT NULL CHECK (status IN ('reserved','settled','released','uncertain')),
  created_at timestamptz NOT NULL,
  resolved_at timestamptz,
  PRIMARY KEY (organization_id, request_id),
  FOREIGN KEY (organization_id, provider) REFERENCES p6one_pulse.provider_connections(organization_id, provider),
  CHECK ((status='settled')=(actual_micros IS NOT NULL)),
  CHECK ((status='settled')=(input_tokens IS NOT NULL)),
  CHECK ((status='settled')=(output_tokens IS NOT NULL)),
  CHECK ((status='reserved')=(resolved_at IS NULL))
);
CREATE INDEX provider_usage_month
 ON p6one_pulse.provider_usage(organization_id,period_start,provider,created_at DESC);
CREATE INDEX provider_usage_actor_recent
 ON p6one_pulse.provider_usage(organization_id,actor_id,created_at DESC);
ALTER TABLE p6one_pulse.provider_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_pulse.provider_usage FROM PUBLIC,anon,authenticated,service_role;

-- The application passes identities obtained from verified sessions, never from request JSON.
-- Preserve the actual PostgREST JWT for the canonical authorizer.
CREATE FUNCTION p6one_pulse.actor_authorized(p_tenant uuid,p_actor uuid,p_session uuid,p_admin boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog
AS $$
<<actor_check>>
DECLARE
  module_key text := CASE WHEN p_admin THEN 'admin' ELSE 'ai' END;
  permission_key text := CASE WHEN p_admin THEN 'ADMIN' ELSE 'READ' END;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_actor OR auth.jwt()->>'session_id' IS DISTINCT FROM p_session::text
    OR NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor
    AND s.aal::text='aal2' AND (s.not_after IS NULL OR s.not_after>statement_timestamp()))
    OR NOT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=p_actor
      AND (NOT p_admin OR lower(btrim(m.role)) IN ('owner','admin','tenant_owner','tenant_admin'))
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp()))
    OR EXISTS (SELECT 1 FROM public.canonical_access_grants g
      WHERE g.organization_id=p_tenant AND g.user_id=p_actor
        AND g.module_key=actor_check.module_key AND g.permission_key=actor_check.permission_key
        AND g.scope_key='tenant' AND g.scope_id IS NULL AND g.effect='deny'
        AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) THEN
    RETURN false;
  END IF;

  RETURN coalesce(public.p6one_authorize(p_tenant,module_key,permission_key),false);
END $$;
REVOKE ALL ON FUNCTION p6one_pulse.actor_authorized(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_pulse.provider_usage_action(
  p_tenant uuid,p_actor uuid,p_session uuid,p_action text,p_provider text,
  p_request_id uuid,p_model text,p_reserved_micros bigint,p_input_tokens integer,
  p_output_tokens integer,p_actual_micros bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
<<usage_action>>
DECLARE
  checked_at timestamptz := statement_timestamp();
  period_start date := date_trunc('month', checked_at AT TIME ZONE 'UTC')::date;
  period_label text := to_char(period_start,'YYYY-MM');
  connection p6one_pulse.provider_connections%ROWTYPE;
  entry p6one_pulse.provider_usage%ROWTYPE;
  providers jsonb;
  recent jsonb;
  quota_limit bigint;
  quota_committed numeric;
  desired_status text;
  burst bigint;
  in_flight bigint;
BEGIN
  IF p_tenant IS NULL OR p_actor IS NULL OR p_session IS NULL OR p_action IS NULL OR
     p_action NOT IN ('summary','available','reserve','settle','release','uncertain','enable','disable') THEN
    RAISE EXCEPTION 'PULSE_USAGE_INVALID' USING ERRCODE='22023';
  END IF;

  IF p_action IN ('settle','release','uncertain') THEN
    -- The original request may complete after sign-out, membership removal or key revocation.
    -- Settlement can only mutate a reservation matching the verified original actor and session.
    PERFORM 1 FROM p6one_pulse.provider_connections c
      WHERE c.organization_id=p_tenant AND c.provider=p_provider FOR UPDATE;
    SELECT * INTO entry FROM p6one_pulse.provider_usage u
      WHERE u.organization_id=p_tenant AND u.request_id=p_request_id
        AND u.actor_id=p_actor AND u.session_id=p_session AND u.provider=p_provider FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PULSE_RESERVATION_NOT_FOUND' USING ERRCODE='P0002'; END IF;
    desired_status := CASE p_action WHEN 'settle' THEN 'settled' WHEN 'release' THEN 'released' ELSE 'uncertain' END;

    IF p_action='settle' AND (p_actual_micros IS NULL OR p_actual_micros NOT BETWEEN 0 AND 100000000000
      OR p_input_tokens IS NULL OR p_input_tokens<0 OR p_output_tokens IS NULL OR p_output_tokens<0) THEN
      RAISE EXCEPTION 'PULSE_USAGE_INVALID' USING ERRCODE='22023';
    END IF;

    IF entry.status=desired_status THEN
      IF desired_status='settled' AND (entry.actual_micros<>p_actual_micros
        OR entry.input_tokens<>p_input_tokens OR entry.output_tokens<>p_output_tokens) THEN
        RAISE EXCEPTION 'PULSE_RESERVATION_CONFLICT' USING ERRCODE='23505';
      END IF;
    ELSIF entry.status='reserved' OR (entry.status='uncertain' AND desired_status='settled') THEN
      UPDATE p6one_pulse.provider_usage AS u SET status=desired_status,resolved_at=checked_at,
        actual_micros=CASE WHEN desired_status='settled' THEN p_actual_micros END,
        input_tokens=CASE WHEN desired_status='settled' THEN p_input_tokens END,
        output_tokens=CASE WHEN desired_status='settled' THEN p_output_tokens END
        WHERE u.organization_id=p_tenant AND u.request_id=p_request_id RETURNING * INTO entry;
    ELSE
      RAISE EXCEPTION 'PULSE_RESERVATION_CONFLICT' USING ERRCODE='23505';
    END IF;

    RETURN jsonb_build_object('status',entry.status,'requestId',entry.request_id,
      'overCeiling',coalesce(entry.actual_micros>entry.reserved_micros,false));
  END IF;

  IF NOT p6one_pulse.actor_authorized(p_tenant,p_actor,p_session,p_action IN ('summary','enable','disable')) THEN
    RAISE EXCEPTION 'PULSE_BYOK_FORBIDDEN' USING ERRCODE='42501';
  END IF;

  IF p_action='available' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('provider',c.provider,'model',c.model) ORDER BY c.provider),'[]'::jsonb)
      INTO providers FROM p6one_pulse.provider_connections c WHERE c.organization_id=p_tenant
      AND c.revoked_at IS NULL AND c.disabled_at IS NULL;
    RETURN jsonb_build_object('period',period_label,'providers',providers);
  END IF;

  IF p_action='summary' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'provider',c.provider,'model',c.model,
      'status',CASE WHEN c.revoked_at IS NOT NULL THEN 'revoked'
        WHEN c.disabled_at IS NOT NULL THEN 'disabled' ELSE 'configured' END,
      'monthlyLimitMicros',c.monthly_limit_cents::bigint*10000,'consumedMicros',totals.consumed,
      'reservedMicros',totals.reserved,'remainingMicros',
      greatest(c.monthly_limit_cents::bigint*10000-totals.consumed-totals.reserved,0),
      'inputTokens',totals.input_tokens,'outputTokens',totals.output_tokens) ORDER BY c.provider),'[]'::jsonb)
    INTO providers FROM p6one_pulse.provider_connections c CROSS JOIN LATERAL (
      SELECT coalesce(sum(u.actual_micros),0) AS consumed,
        coalesce(sum(u.reserved_micros) FILTER (WHERE u.status IN ('reserved','uncertain')),0) AS reserved,
        coalesce(sum(u.input_tokens),0) AS input_tokens,coalesce(sum(u.output_tokens),0) AS output_tokens
      FROM p6one_pulse.provider_usage u
      WHERE u.organization_id=c.organization_id AND u.provider=c.provider
        AND u.period_start=usage_action.period_start
    ) totals WHERE c.organization_id=p_tenant;

    SELECT coalesce(jsonb_agg(jsonb_build_object('provider',u.provider,'model',u.model,'requestId',u.request_id,
      'status',u.status,'reservedMicros',u.reserved_micros,'actualMicros',u.actual_micros,
      'inputTokens',u.input_tokens,'outputTokens',u.output_tokens,'createdAt',u.created_at,
      'resolvedAt',u.resolved_at) ORDER BY u.created_at DESC,u.request_id),'[]'::jsonb)
    INTO recent FROM (
      SELECT * FROM p6one_pulse.provider_usage usage
      WHERE usage.organization_id=p_tenant AND usage.period_start=usage_action.period_start
      ORDER BY usage.created_at DESC,usage.request_id LIMIT 30
    ) u;
    RETURN jsonb_build_object('period',period_label,'providers',providers,'recent',recent);
  END IF;

  IF p_provider IS NULL OR p_provider NOT IN ('openai','anthropic','google') THEN
    RAISE EXCEPTION 'PULSE_USAGE_INVALID' USING ERRCODE='22023';
  END IF;

  IF p_action='reserve' THEN
    IF p_request_id IS NULL OR p_model IS NULL OR p_reserved_micros IS NULL
      OR p_reserved_micros NOT BETWEEN 1 AND 100000000000 THEN
      RAISE EXCEPTION 'PULSE_USAGE_INVALID' USING ERRCODE='22023';
    END IF;
    -- Across all providers per actor. The provider row lock serializes monthly budgets,
    -- credential rotation and quota changes across all actors in the organization.
    PERFORM pg_advisory_xact_lock(hashtextextended('p6one_pulse:'||p_tenant::text||':'||p_actor::text,0));
  END IF;

  SELECT * INTO connection FROM p6one_pulse.provider_connections c
    WHERE c.organization_id=p_tenant AND c.provider=p_provider FOR UPDATE;
  IF NOT FOUND OR connection.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'PULSE_PROVIDER_NOT_CONFIGURED' USING ERRCODE='P0002';
  END IF;

  IF p_action IN ('enable','disable') THEN
    IF (connection.disabled_at IS NOT NULL)<>(p_action='disable') THEN
      UPDATE p6one_pulse.provider_connections c SET disabled_at=CASE WHEN p_action='disable' THEN checked_at END,
        updated_at=checked_at WHERE c.organization_id=p_tenant AND c.provider=p_provider RETURNING * INTO connection;
      INSERT INTO p6one_pulse.provider_connection_events(organization_id,provider,actor_id,session_id,action)
        VALUES (p_tenant,p_provider,p_actor,p_session,'save');
    END IF;
    RETURN p6one_pulse.connection_metadata(connection);
  END IF;

  IF connection.disabled_at IS NOT NULL THEN
    RAISE EXCEPTION 'PULSE_PROVIDER_NOT_CONFIGURED' USING ERRCODE='P0002';
  END IF;
  IF connection.model<>p_model THEN
    RAISE EXCEPTION 'PULSE_PROVIDER_MODEL_CHANGED' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM p6one_pulse.provider_usage u
    WHERE u.organization_id=p_tenant AND u.request_id=p_request_id) THEN
    RAISE EXCEPTION 'PULSE_REQUEST_EXISTS' USING ERRCODE='23505';
  END IF;

  SELECT count(*) FILTER (WHERE u.created_at>checked_at-interval '1 minute'),
    count(*) FILTER (WHERE u.status='reserved')
  INTO burst,in_flight FROM p6one_pulse.provider_usage u WHERE u.organization_id=p_tenant
    AND u.actor_id=p_actor AND u.created_at>checked_at-interval '2 minutes';
  IF burst>=12 OR in_flight>=3 THEN
    RAISE EXCEPTION 'PULSE_RATE_LIMIT' USING ERRCODE='P0001';
  END IF;

  quota_limit := connection.monthly_limit_cents::bigint*10000;
  SELECT coalesce(sum(CASE WHEN u.status='settled' THEN u.actual_micros ELSE u.reserved_micros END),0)
    INTO quota_committed FROM p6one_pulse.provider_usage u
    WHERE u.organization_id=p_tenant AND u.provider=p_provider
      AND u.period_start=usage_action.period_start AND u.status<>'released';
  IF quota_committed+p_reserved_micros>quota_limit THEN
    RAISE EXCEPTION 'PULSE_QUOTA_EXHAUSTED' USING ERRCODE='P0001';
  END IF;

  INSERT INTO p6one_pulse.provider_usage(organization_id,provider,model,request_id,actor_id,session_id,
    period_start,reserved_micros,status,created_at)
  VALUES (p_tenant,p_provider,p_model,p_request_id,p_actor,p_session,period_start,p_reserved_micros,'reserved',checked_at);
  RETURN jsonb_build_object('status','reserved','requestId',p_request_id,'period',period_label,
    'provider',p_provider,'model',p_model,'reservedMicros',p_reserved_micros,
    'remainingMicros',quota_limit-quota_committed-p_reserved_micros,'envelope',connection.credential_envelope);
END $$;
REVOKE ALL ON FUNCTION p6one_pulse.provider_usage_action(uuid,uuid,uuid,text,text,uuid,text,bigint,integer,integer,bigint)
 FROM PUBLIC,anon,authenticated,service_role;
-- Only the app can derive the executor capability. PostgreSQL stores its digest.
CREATE TABLE p6one_pulse.executor_capability (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  digest bytea NOT NULL CHECK (octet_length(digest)=32)
);
ALTER TABLE p6one_pulse.executor_capability ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_pulse.executor_capability FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_pulse.execute_provider_usage(
  p_executor text,p_tenant uuid,p_action text,p_provider text,p_request_id uuid,p_model text,
  p_reserved_micros bigint,p_input_tokens integer,p_output_tokens integer,p_actual_micros bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  actor uuid := auth.uid();
  session_claim text := auth.jwt()->>'session_id';
BEGIN
  IF actor IS NULL OR coalesce(auth.jwt()->>'aal','') <> 'aal2'
     OR coalesce(session_claim,'') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     OR coalesce(p_executor,'') !~ '^[a-f0-9]{64}$'
     OR NOT EXISTS (SELECT 1 FROM p6one_pulse.executor_capability c WHERE c.singleton
         AND c.digest=sha256(convert_to(p_executor,'UTF8'))) THEN
    RAISE EXCEPTION 'PULSE_BYOK_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  RETURN p6one_pulse.provider_usage_action(p_tenant,actor,session_claim::uuid,p_action,p_provider,
    p_request_id,p_model,p_reserved_micros,p_input_tokens,p_output_tokens,p_actual_micros);
END $$;

GRANT USAGE ON SCHEMA p6one_pulse TO authenticated;
REVOKE ALL ON FUNCTION p6one_pulse.execute_provider_usage(text,uuid,text,text,uuid,text,bigint,integer,integer,bigint)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_pulse.execute_provider_usage(text,uuid,text,text,uuid,text,bigint,integer,integer,bigint)
 TO authenticated;

CREATE FUNCTION public.p6_pulse_provider_usage(
  p_executor text,p_tenant uuid,p_action text,p_provider text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL,p_model text DEFAULT NULL,p_reserved_micros bigint DEFAULT NULL,
  p_input_tokens integer DEFAULT NULL,p_output_tokens integer DEFAULT NULL,p_actual_micros bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT p6one_pulse.execute_provider_usage($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
$$;
REVOKE ALL ON FUNCTION public.p6_pulse_provider_usage(text,uuid,text,text,uuid,text,bigint,integer,integer,bigint)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_pulse_provider_usage(text,uuid,text,text,uuid,text,bigint,integer,integer,bigint)
 TO authenticated;

COMMIT;
