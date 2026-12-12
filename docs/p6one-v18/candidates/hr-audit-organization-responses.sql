-- Additive Audit RH response support. Requires the published organization draft and register.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
  IF (
    SELECT count(*) FROM pg_catalog.pg_class
    WHERE oid IN ('public.project_audit_responses'::regclass, 'public.project_audit_events'::regclass)
      AND relrowsecurity
  ) <> 2 OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'public.project_audit_responses'::regclass AND tgname = 'p6_audit_response_guard'
      AND tgfoid = 'p6one_delivery.audit_response_guard()'::regprocedure
      AND tgenabled IN ('O','A')
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger
    WHERE tgrelid = 'public.project_audit_responses'::regclass AND tgname = 'audit_p6_audit_responses'
      AND tgfoid = 'public.log_project_audit_event()'::regprocedure
      AND tgenabled IN ('O','A')
  ) THEN
    RAISE EXCEPTION 'HR_AUDIT_RESPONSE_QMS_PRECONDITION';
  END IF;
  PERFORM 'p6one_delivery.require_hr_audit_access(uuid,boolean)'::regprocedure;
END
$preflight$;

ALTER TABLE public.project_audit_responses ALTER COLUMN project_id DROP NOT NULL;

CREATE POLICY project_audit_responses_hr_direct_boundary ON public.project_audit_responses
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (project_id IS NOT NULL) WITH CHECK (project_id IS NOT NULL);

CREATE POLICY project_audit_response_events_hr_direct_boundary ON public.project_audit_events
  AS RESTRICTIVE FOR ALL TO PUBLIC
  USING (entity_table <> 'project_audit_responses' OR project_id IS NOT NULL)
  WITH CHECK (entity_table <> 'project_audit_responses' OR project_id IS NOT NULL);

CREATE FUNCTION p6one_delivery.hr_audit_response_editable(audit public.project_audits)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $function$
  SELECT audit.status IN ('planned','in_progress')
    AND audit.workflow_stage IN ('planned','prepared','auditing')
    AND audit.archived_at IS NULL
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_response_editable(public.project_audits)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.p6one_hr_audit_responses_read(p_tenant uuid, p_audit uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  result jsonb;
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  SELECT jsonb_build_object(
    'auditId', a.id,
    'assessment', a.assessment,
    'canWrite', p6one_delivery.hr_audit_response_editable(a)
      AND public.p6one_authorize(p_tenant,'quality','WRITE','tenant',NULL) IS TRUE
      AND has_function_privilege('authenticated','public.p6one_hr_audit_responses_save(uuid,uuid,jsonb)','execute'),
    'responses', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'questionId', r.question_id, 'answer', r.answer, 'revision', r.revision, 'comment', r.comment,
        'evidence', r.evidence_reference, 'finding', r.finding, 'score', r.score, 'status', r.workflow_status
      ) ORDER BY r.question_id)
      FROM public.project_audit_responses r WHERE r.audit_id = a.id AND r.organization_id = a.organization_id
        AND r.project_id IS NULL AND r.archived_at IS NULL
    ),'[]'::jsonb)
  ) INTO result
  FROM public.project_audits a WHERE a.id = p_audit AND a.organization_id = p_tenant
    AND a.project_id IS NULL AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
  RETURN result;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_responses_read(uuid,uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_responses_read(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_responses_save(p_tenant uuid, p_audit uuid, p_changes jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  audit public.project_audits;
  previous public.project_audit_responses;
  item jsonb;
  question uuid;
  theme uuid;
  revision integer;
  answer text;
  comment text;
  evidence text;
  finding text;
  workflow text;
  seen uuid[] := '{}';
  changed boolean := false;
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, true);
  IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' OR octet_length(p_changes::text) > 512000
    OR jsonb_array_length(p_changes) NOT BETWEEN 1 AND 40 THEN
    RAISE EXCEPTION 'HR_AUDIT_RESPONSE_INVALID_BATCH' USING ERRCODE = '22023';
  END IF;

  -- Serialize one audit's edits against its workflow transitions, without a tenant-wide lock.
  SELECT * INTO audit FROM public.project_audits a WHERE a.id = p_audit AND a.organization_id = p_tenant
    AND a.project_id IS NULL AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'HR_AUDIT_SCOPE_DENIED' USING ERRCODE = '42501';
  END IF;
  IF p6one_delivery.hr_audit_response_editable(audit) IS NOT TRUE THEN
    RAISE EXCEPTION 'HR_AUDIT_RESPONSE_STAGE_CONFLICT' USING ERRCODE = '40001';
  END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
    IF jsonb_typeof(item) <> 'object' OR EXISTS (
      SELECT 1 FROM jsonb_object_keys(item) key
      WHERE key NOT IN ('questionId','revision','answer','comment','evidence','finding')
    ) OR jsonb_typeof(item->'questionId') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'revision') IS DISTINCT FROM 'number'
      OR item->>'revision' !~ '^[0-9]{1,9}$'
      OR jsonb_typeof(item->'answer') IS DISTINCT FROM 'string'
      OR item->>'answer' NOT IN ('yes','partial','no','na')
      OR coalesce(jsonb_typeof(item->'comment'),'null') NOT IN ('string','null')
      OR coalesce(jsonb_typeof(item->'evidence'),'null') NOT IN ('string','null')
      OR coalesce(jsonb_typeof(item->'finding'),'null') NOT IN ('string','null') THEN
      RAISE EXCEPTION 'HR_AUDIT_RESPONSE_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;

    question := (item->>'questionId')::uuid;
    revision := (item->>'revision')::integer;
    answer := item->>'answer';
    comment := nullif(btrim(item->>'comment'),'');
    evidence := nullif(btrim(item->>'evidence'),'');
    finding := nullif(btrim(item->>'finding'),'');
    IF question = ANY(seen) OR length(comment) > 2000 OR length(evidence) > 500 OR length(finding) > 2000
      OR answer = 'na' AND comment IS NULL THEN
      RAISE EXCEPTION 'HR_AUDIT_RESPONSE_INVALID_INPUT' USING ERRCODE = '22023';
    END IF;
    seen := array_append(seen, question);

    SELECT (snapshot_question->>'theme_id')::uuid INTO theme
    FROM jsonb_array_elements(audit.template_snapshot->'questions') snapshot_question
    WHERE (snapshot_question->>'id')::uuid = question;
    IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_QUESTION_SCOPE_DENIED' USING ERRCODE = '42501'; END IF;

    SELECT * INTO previous FROM public.project_audit_responses r
    WHERE r.audit_id = audit.id AND r.organization_id = p_tenant AND r.question_id = question
      AND r.project_id IS NULL FOR UPDATE;
    IF previous.archived_at IS NOT NULL THEN
      RAISE EXCEPTION 'HR_AUDIT_RESPONSE_STAGE_CONFLICT' USING ERRCODE = '40001';
    END IF;
    IF previous.id IS NOT NULL
      AND (previous.answer,previous.comment,previous.evidence_reference,previous.finding) IS NOT DISTINCT FROM
        (answer,comment,evidence,finding)
      AND (previous.revision = revision OR previous.revision = revision + 1) THEN
      CONTINUE;
    END IF;
    IF coalesce(previous.revision,0) <> revision OR previous.workflow_status = 'validated' THEN
      RAISE EXCEPTION 'HR_AUDIT_RESPONSE_STALE' USING ERRCODE = '40001';
    END IF;

    workflow := CASE WHEN answer IN ('no','partial') THEN 'reserved' ELSE 'treated' END;
    IF previous.id IS NULL THEN
      INSERT INTO public.project_audit_responses (
        organization_id, audit_id, theme_id, question_id, answer, comment, evidence_reference, finding, workflow_status
      ) VALUES (p_tenant,audit.id,theme,question,answer,comment,evidence,finding,workflow);
    ELSE
      UPDATE public.project_audit_responses
      SET answer = (item->>'answer'), comment = nullif(btrim(item->>'comment'),''),
        evidence_reference = evidence, finding = nullif(btrim(item->>'finding'),''),
        workflow_status = workflow, revision = public.project_audit_responses.revision + 1
      WHERE id = previous.id;
    END IF;
    changed := true;
  END LOOP;

  IF changed THEN
    -- The QMS record trigger recalculates the canonical assessment once, after the complete batch.
    UPDATE public.project_audits SET status = 'in_progress', workflow_stage = 'auditing', updated_at = clock_timestamp()
    WHERE id = audit.id;
  END IF;
  RETURN public.p6one_hr_audit_responses_read(p_tenant,p_audit);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_responses_save(uuid,uuid,jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_responses_save(uuid,uuid,jsonb) TO authenticated;

-- Existing project audits keep their per-row refresh. The organization batch
-- refreshes once in its canonical record trigger above.
DO $guard$
DECLARE
  definition text := pg_get_functiondef('public.refresh_project_audit_score_trigger()'::regprocedure);
  anchor constant text := '  if tg_op = ''DELETE'' then';
BEGIN
  IF cardinality(string_to_array(definition, anchor)) <> 2 THEN
    RAISE EXCEPTION 'HR_AUDIT_RESPONSE_REFRESH_BASELINE_CHANGED';
  END IF;
  EXECUTE replace(definition, anchor, $fragment$
  IF (CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END) IS NULL THEN RETURN NULL; END IF;
  if tg_op = 'DELETE' then$fragment$);
END
$guard$;

NOTIFY pgrst, 'reload schema';
COMMIT;
