-- This test targets an empty, isolated PostgreSQL fixture; never run it on a populated database.
\set ON_ERROR_STOP on
CREATE SCHEMA auth;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA p6one_pulse;
REVOKE ALL ON SCHEMA p6one_pulse FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE public.organizations (id uuid PRIMARY KEY);
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE TABLE auth.sessions (id uuid PRIMARY KEY,user_id uuid,aal text,not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('pulse.fixture.uid',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('pulse.fixture.jwt',true),'')::jsonb,'{}'::jsonb)$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1::text=current_setting('pulse.fixture.tenant',true) AND $2 IN ('ai','documents') AND $3='READ'
$$;
INSERT INTO public.organizations VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.users VALUES ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aal2',NULL),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','aal2',NULL),
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','aal2',now()-interval '1 minute');

\ir ../../docs/p6one-v18/candidates/pulse-private-history/20261201063418_p6one_pulse_private_history.sql
DO $$BEGIN
  IF has_table_privilege('authenticated','p6one_pulse.prompt_threads','SELECT') THEN RAISE EXCEPTION 'table exposed'; END IF;
END$$;
SET role authenticated;
SET pulse.fixture.tenant='00000000-0000-4000-8000-000000000001';
SET pulse.fixture.uid='10000000-0000-4000-8000-000000000001';
SET pulse.fixture.jwt='{"aal":"aal2","session_id":"20000000-0000-4000-8000-000000000001"}';
DO $$
DECLARE tenant uuid := '00000000-0000-4000-8000-000000000001';
  thread uuid := '30000000-0000-4000-8000-000000000001';
  msg uuid := '40000000-0000-4000-8000-000000000001';
  data jsonb;
BEGIN
  PERFORM public.p6_pulse_prompt_threads(tenant,'append',thread,msg,'Quelle est ma marge ?',true);
  PERFORM public.p6_pulse_prompt_threads(tenant,'append',thread,msg,'duplicate',true);
  PERFORM public.p6_pulse_prompt_threads(tenant,'rename',thread,p_text=>'Marge');
  data:=public.p6_pulse_prompt_threads(tenant,'read',thread);
  IF jsonb_array_length(data)<>1 OR data->0->>'question'<>'Quelle est ma marge ?' THEN RAISE EXCEPTION 'append / idempotence'; END IF;
  IF public.p6_pulse_prompt_threads(tenant,'list')->0->>'title'<>'Marge' THEN RAISE EXCEPTION 'rename'; END IF;
  BEGIN
    PERFORM public.p6_pulse_prompt_threads('00000000-0000-4000-8000-000000000002','list');
    RAISE EXCEPTION 'cross tenant permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('pulse.fixture.uid','10000000-0000-4000-8000-000000000002',true);
  PERFORM set_config('pulse.fixture.jwt','{"aal":"aal2","session_id":"20000000-0000-4000-8000-000000000002"}',true);
  IF public.p6_pulse_prompt_threads(tenant,'list')<>'[]'::jsonb THEN RAISE EXCEPTION 'shared tenant peer read'; END IF;
  BEGIN
    PERFORM public.p6_pulse_prompt_threads(tenant,'read',thread);
    RAISE EXCEPTION 'peer thread accessible';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  PERFORM public.p6_pulse_prompt_threads(tenant,'delete',thread);
  PERFORM set_config('pulse.fixture.uid','10000000-0000-4000-8000-000000000001',true);
  PERFORM set_config('pulse.fixture.jwt','{"aal":"aal1","session_id":"20000000-0000-4000-8000-000000000001"}',true);
  BEGIN
    PERFORM public.p6_pulse_prompt_threads(tenant,'list');
    RAISE EXCEPTION 'AAL1 permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('pulse.fixture.jwt','{"aal":"aal2","session_id":"20000000-0000-4000-8000-000000000003"}',true);
  BEGIN
    PERFORM public.p6_pulse_prompt_threads(tenant,'list');
    RAISE EXCEPTION 'expired session permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('pulse.fixture.jwt','{"aal":"aal2","session_id":"20000000-0000-4000-8000-000000000001"}',true);
  IF jsonb_array_length(public.p6_pulse_prompt_threads(tenant,'list'))<>1 THEN RAISE EXCEPTION 'peer could delete'; END IF;
  PERFORM public.p6_pulse_prompt_threads(tenant,'delete',thread);
  IF public.p6_pulse_prompt_threads(tenant,'list')<>'[]'::jsonb THEN RAISE EXCEPTION 'own delete failed'; END IF;
END $$;
RESET role;
SET role anon;
DO $$BEGIN
  IF has_function_privilege('anon','public.p6_pulse_prompt_threads(uuid,text,uuid,uuid,text,boolean)','EXECUTE') THEN RAISE EXCEPTION 'anonymous execute'; END IF;
END$$;
