\set ON_ERROR_STOP on
\ir pulse-prompt-history.pg.sql
RESET role;
\ir ../../docs/p6one-v18/candidates/pulse-private-history/pulse-private-history-context.sql

DO $$BEGIN
  IF has_function_privilege('anon','public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb)','EXECUTE') OR
     has_function_privilege('service_role','public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'unexpected access';
  END IF;
END$$;
SET ROLE authenticated;
SET pulse.fixture.tenant='00000000-0000-4000-8000-000000000001';
SET pulse.fixture.uid='10000000-0000-4000-8000-000000000001';
SET pulse.fixture.jwt='{"aal":"aal2","session_id":"20000000-0000-4000-8000-000000000001"}';

DO $test$
DECLARE
  tenant uuid := '00000000-0000-4000-8000-000000000001';
  thread uuid := '30000000-0000-4000-8000-000000000001';
  first_turn uuid := '40000000-0000-4000-8000-000000000001';
  next_turn uuid := '40000000-0000-4000-8000-000000000002';
  context jsonb := '{"language":"FR","context":{"project":"PRJ-2026-003","period":"2026-11"},"previousQuestion":"Quelle marge ?"}';
  saved jsonb;
BEGIN
  PERFORM public.p6_pulse_prompt_threads(tenant,'append',thread,first_turn,'Quelle marge ?',true);
  IF public.p6_pulse_prompt_context(tenant,'list')->0->>'id'<>thread::text THEN
    RAISE EXCEPTION 'legacy thread missing from context list';
  END IF;
  PERFORM public.p6_pulse_prompt_context(tenant,'append',thread,next_turn,'Et en novembre ?',false,context);
  PERFORM public.p6_pulse_prompt_context(tenant,'append',thread,next_turn,'Et en novembre ?',false,
    '{"language":"EN","context":{}}');
  saved:=public.p6_pulse_prompt_threads(tenant,'read',thread);
  IF jsonb_array_length(saved)<>2 OR saved->0 ? 'replay' OR saved->1->'replay' IS DISTINCT FROM context THEN
    RAISE EXCEPTION 'turn order / context immutability / legacy read';
  END IF;
  BEGIN
    PERFORM public.p6_pulse_prompt_context(tenant,'append',thread,gen_random_uuid(),'Question',false,
      '{"language":"FR","context":{},"answer":"must not persist"}');
    RAISE EXCEPTION 'business reply persisted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.p6_pulse_prompt_context(tenant,'append',thread,gen_random_uuid(),'Question',false,
      '{"language":"FR","context":{"project":"../unrelated"}}');
    RAISE EXCEPTION 'invalid reference persisted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.p6_pulse_prompt_context('00000000-0000-4000-8000-000000000002','list');
    RAISE EXCEPTION 'cross tenant list permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('pulse.fixture.uid','10000000-0000-4000-8000-000000000002',true);
  PERFORM set_config('pulse.fixture.jwt','{"aal":"aal2","session_id":"20000000-0000-4000-8000-000000000002"}',true);
  IF public.p6_pulse_prompt_context(tenant,'list')<>'[]'::jsonb THEN RAISE EXCEPTION 'other owner visible'; END IF;
  BEGIN
    PERFORM public.p6_pulse_prompt_context(tenant,'append',thread,next_turn,'Et en novembre ?',false,context);
    RAISE EXCEPTION 'other owner append permitted';
  EXCEPTION WHEN no_data_found THEN NULL; END;
  PERFORM set_config('pulse.fixture.jwt','{"aal":"aal1","session_id":"20000000-0000-4000-8000-000000000002"}',true);
  BEGIN
    PERFORM public.p6_pulse_prompt_context(tenant,'list');
    RAISE EXCEPTION 'AAL1 permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS contextual turn order, compatibility, ACL, AAL2, tenant and user isolation';
END
$test$;

RESET role;
\ir ../../docs/p6one-v18/candidates/pulse-private-history/pulse-private-history-context-rollback.sql
DO $rollback$
BEGIN
  IF to_regprocedure('public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb)') IS NOT NULL OR
     NOT EXISTS (SELECT FROM p6one_pulse.prompt_threads
       WHERE id='30000000-0000-4000-8000-000000000001' AND jsonb_array_length(prompts)=2
         AND prompts->1 ? 'replay') THEN
    RAISE EXCEPTION 'rollback removed data or left a context endpoint';
  END IF;
END
$rollback$;
