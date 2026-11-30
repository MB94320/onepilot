-- Run on a disposable PostgreSQL instance without application data.
\set ON_ERROR_STOP 1
DO $$
BEGIN
 IF to_regnamespace('auth') IS NOT NULL OR to_regnamespace('p6one_pulse') IS NOT NULL
    OR to_regclass('public.organizations') IS NOT NULL
    OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('authenticated','anon','service_role'))
 THEN
  RAISE EXCEPTION 'Use a disposable PostgreSQL instance without application roles or tables';
 END IF;
END $$;
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claims',true)::jsonb->>'sub','')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT current_setting('request.jwt.claims',true)::jsonb
$$;
CREATE TABLE auth.sessions (id uuid PRIMARY KEY,user_id uuid NOT NULL,aal text,not_after timestamptz);
CREATE TABLE public.organizations (id uuid PRIMARY KEY);
CREATE TABLE public.organization_members (
 organization_id uuid NOT NULL,user_id uuid NOT NULL,role text NOT NULL,status text NOT NULL,
 starts_at timestamptz NOT NULL DEFAULT now(),ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz
);
CREATE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $2='admin' AND $3='ADMIN'
   AND current_setting('request.jwt.claims')::jsonb->>'testDeny' IS NULL
$$;
INSERT INTO public.organizations(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO public.organization_members (organization_id,user_id,role,status)
VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','owner','active');
INSERT INTO auth.sessions VALUES
 ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000003','aal2',NULL),
 ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000003','aal2',now()-interval '1 day');

\ir ../../supabase/migrations/20261130115035_p6one_ai_provider_connections.sql

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_pulse_provider_connections(uuid,text,text,text,text,integer,text)','execute')
    OR has_table_privilege('authenticated','p6one_pulse.provider_connections','select')
    OR has_table_privilege('service_role','p6one_pulse.provider_connections','select')
 THEN RAISE EXCEPTION 'INVALID_GRANTS'; END IF;
END $$;

SET ROLE authenticated;
SET request.jwt.claims ='{"sub":"00000000-0000-4000-8000-000000000003","session_id":"00000000-0000-4000-8000-000000000004","aal":"aal2"}';
DO $$
DECLARE
 tenant uuid := '00000000-0000-4000-8000-000000000001';
 foreign_tenant uuid := '00000000-0000-4000-8000-000000000002';
 fixture_envelope text := 'v1.' || repeat('a',16) || '.' || repeat('b',22) || '.' || repeat('c',400);
 claims text := current_setting('request.jwt.claims');
 result jsonb;
BEGIN
 IF public.p6_pulse_provider_connections(tenant,'list') <> '[]'::jsonb THEN RAISE EXCEPTION 'EXPECTED_EMPTY'; END IF;
 BEGIN
  PERFORM public.p6_pulse_provider_connections(tenant,'save','openai','gpt-5.4-mini','Demo',500);
  RAISE EXCEPTION 'EMPTY_KEY_WRITTEN';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 BEGIN
  PERFORM public.p6_pulse_provider_connections(tenant,'save','openai','sk-looks-like-a-key','Demo',500,fixture_envelope);
  RAISE EXCEPTION 'SECRET_LIKE_MODEL_WRITTEN';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 result:=public.p6_pulse_provider_connections(tenant,'save','openai','gpt-5.4-mini','Demo',500,fixture_envelope);
 IF result->>'status'<>'configured' OR result::text LIKE '%'||fixture_envelope||'%' OR result ? 'credential_envelope'
 THEN RAISE EXCEPTION 'CREDENTIAL_EXPOSURE'; END IF;
 result:=public.p6_pulse_provider_connections(tenant,'save','openai','gpt-5.4-mini','Renamed Demo',600);
 IF result->>'accountLabel'<>'Renamed Demo' OR (result->>'monthlyLimitCents')::integer<>600 THEN RAISE EXCEPTION 'SAVE_FAILED'; END IF;
 BEGIN
  PERFORM public.p6_pulse_provider_connections(foreign_tenant,'list');
  RAISE EXCEPTION 'FOREIGN_TENANT_EXPOSED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('request.jwt.claims',replace(claims,'aal2','aal1'),true);
 BEGIN
  PERFORM public.p6_pulse_provider_connections(tenant,'list');
  RAISE EXCEPTION 'AAL1_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('request.jwt.claims', replace(claims,'000000000004','000000000005'),true);
 BEGIN
  PERFORM public.p6_pulse_provider_connections(tenant,'list');
  RAISE EXCEPTION 'EXPIRED_SESSION_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('request.jwt.claims', (claims::jsonb || '{"testDeny":true}'::jsonb)::text,true);
 BEGIN
  PERFORM public.p6_pulse_provider_connections(tenant,'list');
  RAISE EXCEPTION 'CANONICAL_DENIAL_IGNORED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('request.jwt.claims',claims,true);
 result:=public.p6_pulse_provider_connections(tenant,'revoke','openai');
 IF result->>'status'<>'revoked' THEN RAISE EXCEPTION 'REVOKE_FAILED'; END IF;
 PERFORM public.p6_pulse_provider_connections(tenant,'revoke','openai');
END $$;

RESET ROLE;
DO $$
BEGIN
 IF (SELECT count(*) FROM p6one_pulse.provider_connection_events)<>3
   OR EXISTS(SELECT 1 FROM p6one_pulse.provider_connections WHERE credential_envelope IS NOT NULL)
 THEN RAISE EXCEPTION 'INVALID_AUDIT_OR_REVOCATION'; END IF;
END $$;
SELECT 'PULSE_BYOK_SQL_PASS' AS result;
