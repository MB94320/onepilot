BEGIN;

CREATE TABLE p6one_pulse.prompt_threads (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  title text NOT NULL DEFAULT '' CHECK (length(title) <= 100),
  prompts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(prompts)='array' AND jsonb_array_length(prompts)<=30),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id, owner_user_id, id)
);
CREATE INDEX pulse_prompt_threads_recent ON p6one_pulse.prompt_threads (organization_id, owner_user_id, updated_at DESC, id);
ALTER TABLE p6one_pulse.prompt_threads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_pulse.prompt_threads FROM PUBLIC, anon, authenticated, service_role;

-- Store user-authored text only. Source facts, generated replies and credentials never enter the archive.
CREATE FUNCTION p6one_pulse.manage_prompt_threads(
  p_tenant uuid, p_action text, p_thread uuid, p_turn uuid, p_text text, p_start boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  actor uuid := auth.uid();
  session_claim text := auth.jwt()->>'session_id';
  cutoff timestamptz := statement_timestamp() - interval '30 days';
  thread p6one_pulse.prompt_threads%ROWTYPE;
BEGIN
  IF actor IS NULL OR coalesce(auth.jwt()->>'aal','') <> 'aal2' OR
     coalesce(session_claim,'') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' THEN
    RAISE EXCEPTION 'PULSE_HISTORY_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF p_tenant IS NULL OR NOT EXISTS (
      SELECT 1 FROM auth.sessions s WHERE s.id=session_claim::uuid AND s.user_id=actor
        AND s.aal::text='aal2' AND (s.not_after IS NULL OR s.not_after>statement_timestamp()))
     OR NOT coalesce(public.p6one_authorize(p_tenant,'ai','READ'),false)
     OR NOT coalesce(public.p6one_authorize(p_tenant,'documents','READ'),false) THEN
    RAISE EXCEPTION 'PULSE_HISTORY_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF p_action='list' THEN
    RETURN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',id,'title',title,'updatedAt',updated_at) ORDER BY updated_at DESC,id)
      FROM p6one_pulse.prompt_threads
      WHERE organization_id=p_tenant AND owner_user_id=actor AND updated_at>=cutoff), '[]'::jsonb);
  END IF;
  IF p_thread IS NULL OR p_action IS NULL OR p_action NOT IN ('read','append','rename','delete') THEN
    RAISE EXCEPTION 'PULSE_HISTORY_INVALID' USING ERRCODE='22023';
  END IF;
  IF p_action='read' THEN
    SELECT * INTO thread FROM p6one_pulse.prompt_threads
      WHERE organization_id=p_tenant AND owner_user_id=actor AND id=p_thread AND updated_at>=cutoff;
    IF NOT FOUND THEN RAISE EXCEPTION 'PULSE_HISTORY_NOT_FOUND' USING ERRCODE='P0002'; END IF;
    RETURN thread.prompts;
  END IF;

  -- Serialize writes within one author/tenant. Retained threads and turns are both bounded.
  PERFORM pg_advisory_xact_lock(hashtextextended('pulse-history:'||p_tenant::text||':'||actor::text,0));
  DELETE FROM p6one_pulse.prompt_threads
    WHERE organization_id=p_tenant AND owner_user_id=actor AND updated_at<cutoff;
  IF p_action='delete' THEN
    DELETE FROM p6one_pulse.prompt_threads WHERE organization_id=p_tenant AND owner_user_id=actor AND id=p_thread;
    RETURN 'null'::jsonb;
  END IF;
  IF p_text IS NULL OR btrim(p_text)='' OR length(p_text)>(CASE WHEN p_action='rename' THEN 100 ELSE 2000 END)
     OR p_text ~ '([sS][kK]-(proj-|ant-)?[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{30,}|[Bb]earer +[A-Za-z0-9_.-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)' THEN
    RAISE EXCEPTION 'PULSE_HISTORY_INVALID' USING ERRCODE='22023';
  END IF;
  IF p_action='rename' THEN
    UPDATE p6one_pulse.prompt_threads SET title=btrim(p_text)
      WHERE organization_id=p_tenant AND owner_user_id=actor AND id=p_thread
      RETURNING * INTO thread;
    IF NOT FOUND THEN RAISE EXCEPTION 'PULSE_HISTORY_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  ELSE
    IF p_turn IS NULL THEN RAISE EXCEPTION 'PULSE_HISTORY_INVALID' USING ERRCODE='22023'; END IF;
    SELECT * INTO thread FROM p6one_pulse.prompt_threads
      WHERE organization_id=p_tenant AND owner_user_id=actor AND id=p_thread;
    IF NOT FOUND THEN
      IF p_start IS DISTINCT FROM true THEN RAISE EXCEPTION 'PULSE_HISTORY_NOT_FOUND' USING ERRCODE='P0002'; END IF;
      IF (SELECT count(*) FROM p6one_pulse.prompt_threads WHERE organization_id=p_tenant AND owner_user_id=actor)>=30 THEN
        RAISE EXCEPTION 'PULSE_HISTORY_LIMIT' USING ERRCODE='54000';
      END IF;
      INSERT INTO p6one_pulse.prompt_threads(organization_id,owner_user_id,id)
        VALUES (p_tenant,actor,p_thread) RETURNING * INTO thread;
    END IF;
    IF NOT thread.prompts @> jsonb_build_array(jsonb_build_object('id',p_turn)) THEN
      UPDATE p6one_pulse.prompt_threads SET
        prompts=(CASE WHEN jsonb_array_length(thread.prompts)=30 THEN thread.prompts-0 ELSE thread.prompts END)
          || jsonb_build_array(jsonb_build_object('id',p_turn,'question',btrim(p_text))),
        updated_at=statement_timestamp()
        WHERE organization_id=p_tenant AND owner_user_id=actor AND id=p_thread
        RETURNING * INTO thread;
    END IF;
  END IF;
  RETURN jsonb_build_object('id',thread.id,'title',thread.title,'updatedAt',thread.updated_at);
END;
$$;
REVOKE ALL ON FUNCTION p6one_pulse.manage_prompt_threads(uuid,text,uuid,uuid,text,boolean)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.p6_pulse_prompt_threads(
  p_tenant uuid, p_action text, p_thread uuid DEFAULT NULL, p_turn uuid DEFAULT NULL,
  p_text text DEFAULT NULL, p_start boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT p6one_pulse.manage_prompt_threads(p_tenant,p_action,p_thread,p_turn,p_text,p_start)
$$;
REVOKE ALL ON FUNCTION public.p6_pulse_prompt_threads(uuid,text,uuid,uuid,text,boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_pulse_prompt_threads(uuid,text,uuid,uuid,text,boolean) TO authenticated;

COMMIT;
