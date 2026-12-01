BEGIN;

-- Candidate layered over the deployed private prompt history. The context is
-- user-supplied query metadata. Results and protected source records stay out.
CREATE FUNCTION p6one_pulse.manage_prompt_context(
  p_tenant uuid, p_action text, p_thread uuid, p_turn uuid,
  p_text text, p_start boolean, p_replay jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
  receipt jsonb;
  replay_context jsonb;
  field record;
BEGIN
  IF p_action='list' AND p_replay IS NULL THEN
    RETURN p6one_pulse.manage_prompt_threads(p_tenant,'list',NULL,NULL,NULL,false);
  END IF;
  IF p_action IS DISTINCT FROM 'append' OR jsonb_typeof(p_replay) IS DISTINCT FROM 'object'
    OR octet_length(p_replay::text)>16000
    OR NOT coalesce(p_replay->>'language' IN ('FR','EN'),false)
    OR jsonb_typeof(p_replay->'context') IS DISTINCT FROM 'object'
    OR (p_replay - ARRAY['language','context','previousQuestion'])<>'{}'::jsonb
    OR (p_replay ? 'previousQuestion' AND
      (jsonb_typeof(p_replay->'previousQuestion') IS DISTINCT FROM 'string'
       OR length(btrim(p_replay->>'previousQuestion')) NOT BETWEEN 1 AND 2000))
    OR p_replay::text ~* '([sS][kK]-(proj-|ant-)?[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{30,}|[Bb]earer +[A-Za-z0-9_.-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)' THEN
    RAISE EXCEPTION 'PULSE_HISTORY_CONTEXT_INVALID' USING ERRCODE='22023';
  END IF;
  replay_context:=p_replay->'context';
  FOR field IN SELECT key,value FROM jsonb_each(replay_context) LOOP
    IF field.key NOT IN ('domain','project','client','period','scope')
      OR jsonb_typeof(field.value) IS DISTINCT FROM 'string'
      OR length(field.value #>> '{}')>(CASE WHEN field.key='project' THEN 485 ELSE 80 END) THEN
      RAISE EXCEPTION 'PULSE_HISTORY_CONTEXT_INVALID' USING ERRCODE='22023';
    END IF;
  END LOOP;
  IF (replay_context ? 'scope' AND replay_context->>'scope' NOT IN ('page','project','projects','client','portfolio'))
    OR (replay_context ? 'period' AND replay_context->>'period' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
    OR (replay_context ? 'client' AND replay_context->>'client' !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
    OR (replay_context ? 'project' AND replay_context->>'project' !~* '^[0-9a-z][0-9a-z._-]{0,79}( *, *[0-9a-z][0-9a-z._-]{0,79}){0,5}$') THEN
    RAISE EXCEPTION 'PULSE_HISTORY_CONTEXT_INVALID' USING ERRCODE='22023';
  END IF;

  -- Reuse the production AAL2, live session, module ACL, tenant, ownership,
  -- retention, quotas and advisory lock. That lock lasts through annotation.
  receipt:=p6one_pulse.manage_prompt_threads(p_tenant,'append',p_thread,p_turn,p_text,p_start);
  UPDATE p6one_pulse.prompt_threads AS thread
    SET prompts=(
      SELECT jsonb_agg(
        CASE WHEN item->>'id'=p_turn::text AND item->>'question'=btrim(p_text) AND NOT item ? 'replay'
          THEN item || jsonb_build_object('replay',p_replay) ELSE item END
        ORDER BY position)
      FROM jsonb_array_elements(thread.prompts) WITH ORDINALITY AS turns(item,position))
    WHERE organization_id=p_tenant AND owner_user_id=auth.uid() AND id=p_thread
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(thread.prompts) item
        WHERE item->>'id'=p_turn::text AND item->>'question'=btrim(p_text) AND NOT item ? 'replay');
  RETURN receipt;
END
$fn$;
REVOKE ALL ON FUNCTION p6one_pulse.manage_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_pulse.manage_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb) TO authenticated;

CREATE FUNCTION public.p6_pulse_prompt_context(
  p_tenant uuid, p_action text, p_thread uuid DEFAULT NULL, p_turn uuid DEFAULT NULL,
  p_text text DEFAULT NULL, p_start boolean DEFAULT false, p_replay jsonb DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog
RETURN p6one_pulse.manage_prompt_context(p_tenant,p_action,p_thread,p_turn,p_text,p_start,p_replay);

REVOKE ALL ON FUNCTION public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb) TO authenticated;

COMMIT;
