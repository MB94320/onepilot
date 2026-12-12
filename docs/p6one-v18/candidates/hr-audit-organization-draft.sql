-- Local candidate. Depends on hr-audit-template-v1.sql and the signed QMS engine.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
  IF (
    SELECT count(*) FROM pg_catalog.pg_class
    WHERE oid IN (
      'public.project_audits'::regclass, 'public.project_audit_events'::regclass,
      'public.project_audit_themes'::regclass, 'public.project_audit_questions'::regclass
    ) AND relrowsecurity
  ) <> 4 THEN
    RAISE EXCEPTION 'HR_AUDIT_RLS_PRECONDITION';
  END IF;
  PERFORM 'p6one_delivery.hr_audit_template_v1()'::regprocedure;
  PERFORM 'p6one_delivery.next_number(uuid,text)'::regprocedure;
  PERFORM 'p6one_session_read.require_active(boolean)'::regprocedure;
END
$preflight$;

ALTER TABLE public.project_audits ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE public.project_audits ADD CONSTRAINT project_audits_governed_scope CHECK (
  (
    project_id IS NOT NULL
    AND template_id IS DISTINCT FROM 'P6ONE_HR_AUDIT'
  ) OR (
    project_id IS NULL
    AND audit_type = 'internal'
    AND template_id IS NOT DISTINCT FROM 'P6ONE_HR_AUDIT'
    AND template_version IS NOT DISTINCT FROM 1
  )
);
ALTER TABLE public.project_audit_themes
  DROP CONSTRAINT project_audit_themes_audit_scope_check,
  ADD CONSTRAINT project_audit_themes_audit_scope_check CHECK (audit_scope IN ('avv', 'delivery', 'hr'));

-- No direct data access to the organization scope, including through the legacy QMS registry.
CREATE POLICY project_audits_hr_direct_boundary ON public.project_audits
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (project_id IS NOT NULL) WITH CHECK (project_id IS NOT NULL);
CREATE POLICY project_audit_events_hr_direct_boundary ON public.project_audit_events
  AS RESTRICTIVE FOR ALL TO PUBLIC
  USING (entity_table <> 'project_audits' OR project_id IS NOT NULL)
  WITH CHECK (entity_table <> 'project_audits' OR project_id IS NOT NULL);
CREATE POLICY project_audit_themes_hr_direct_boundary ON public.project_audit_themes
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (audit_scope <> 'hr') WITH CHECK (audit_scope <> 'hr');
CREATE POLICY project_audit_questions_hr_direct_boundary ON public.project_audit_questions
  AS RESTRICTIVE FOR ALL TO PUBLIC USING (template_id IS DISTINCT FROM 'P6ONE_HR_AUDIT')
  WITH CHECK (template_id IS DISTINCT FROM 'P6ONE_HR_AUDIT' AND code !~ '^RH-A[0-9]{2}$');

CREATE FUNCTION p6one_delivery.prepare_hr_audit_snapshot(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
AS $function$
DECLARE
  reference jsonb := p6one_delivery.hr_audit_template_v1();
  themes jsonb;
  questions jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('hr-audit-catalog:' || p_tenant::text, 0));

  INSERT INTO public.project_audit_themes (organization_id, code, name, display_order, audit_scope)
  SELECT p_tenant, 'RH-V1-' || theme.code, theme.name, theme.display_order, 'hr'
  FROM jsonb_to_recordset(reference->'themes') AS theme(code text, name text, display_order integer)
  ON CONFLICT (organization_id, code) DO NOTHING;

  INSERT INTO public.project_audit_questions (
    organization_id, theme_id, code, question_order, question_text, weight,
    mandatory, template_id, template_version, source_reference
  )
  SELECT p_tenant, theme.id, item.code, item.question_order, item.question_text, item.weight,
    item.mandatory, reference->>'id', (reference->>'version')::integer, item.code
  FROM jsonb_to_recordset(reference->'questions') AS item(
    code text, theme_code text, question_order integer, question_text text, weight numeric, mandatory boolean
  )
  JOIN public.project_audit_themes theme ON theme.organization_id = p_tenant
    AND theme.code = 'RH-V1-' || item.theme_code AND theme.audit_scope = 'hr' AND theme.archived_at IS NULL
  ON CONFLICT (organization_id, code) DO NOTHING;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', theme.id, 'code', theme.code, 'name', theme.name, 'name_en', item.name_en,
      'display_order', theme.display_order, 'audit_scope', theme.audit_scope
    ) ORDER BY theme.display_order
  ) INTO themes
  FROM jsonb_to_recordset(reference->'themes') AS item(code text, name text, name_en text, display_order integer)
  JOIN public.project_audit_themes theme ON theme.organization_id = p_tenant
    AND theme.code = 'RH-V1-' || item.code AND theme.audit_scope = 'hr' AND theme.archived_at IS NULL
    AND theme.name = item.name AND theme.display_order = item.display_order;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', question.id, 'theme_id', question.theme_id, 'code', question.code,
      'question_order', question.question_order, 'question_text', question.question_text,
      'conformity_criteria', item.conformity_criteria, 'evidence_examples', item.evidence_examples,
      'weight', question.weight, 'mandatory', question.mandatory, 'critical', question.critical
    ) ORDER BY question.question_order
  ) INTO questions
  FROM jsonb_to_recordset(reference->'questions') AS item(
    code text, theme_code text, question_order integer, question_text text, conformity_criteria text,
    evidence_examples text, weight numeric, mandatory boolean
  )
  JOIN public.project_audit_themes theme ON theme.organization_id = p_tenant
    AND theme.code = 'RH-V1-' || item.theme_code AND theme.audit_scope = 'hr' AND theme.archived_at IS NULL
  JOIN public.project_audit_questions question ON question.organization_id = p_tenant
    AND question.theme_id = theme.id AND question.code = item.code AND question.template_id = reference->>'id'
    AND question.template_version = (reference->>'version')::integer AND question.archived_at IS NULL
    AND question.question_order = item.question_order AND question.question_text = item.question_text
    AND question.weight = item.weight AND question.mandatory = item.mandatory
    AND question.default_answer IS NULL AND question.default_comment IS NULL;

  IF jsonb_array_length(themes) IS DISTINCT FROM 8 OR jsonb_array_length(questions) IS DISTINCT FROM 40 THEN
    RAISE EXCEPTION 'HR_AUDIT_TEMPLATE_MISMATCH';
  END IF;
  RETURN reference || jsonb_build_object('themes', themes, 'questions', questions);
END
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.prepare_hr_audit_snapshot(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- Historical audits still run the complete original guarded workflow.
-- Extend only the project check and the immutable template source.
DO $guard$
DECLARE
  definition text := pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure);
  project_anchor constant text := 'IF NOT EXISTS(SELECT 1 FROM public.project_projects p WHERE p.id=NEW.project_id AND p.organization_id=NEW.organization_id) THEN';
  template_anchor constant text := 'IF NEW.template_id IS NOT NULL AND NEW.template_id<>''P6ONE_LEGACY_AUDIT_CAPTURE'' AND (TG_OP=''INSERT'' OR OLD.template_snapshot IS NULL) THEN';
BEGIN
  IF cardinality(string_to_array(definition, project_anchor)) <> 2
    OR cardinality(string_to_array(definition, template_anchor)) <> 2 THEN
    RAISE EXCEPTION 'HR_AUDIT_QMS_GUARD_BASELINE_CHANGED';
  END IF;
  definition := replace(definition, project_anchor,
    'IF NEW.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects p WHERE p.id=NEW.project_id AND p.organization_id=NEW.organization_id) THEN');
  definition := replace(definition, template_anchor, $fragment$
IF NEW.project_id IS NULL AND NEW.template_id='P6ONE_HR_AUDIT' AND (TG_OP='INSERT' OR OLD.template_snapshot IS NULL) THEN
  NEW.template_snapshot:=p6one_delivery.prepare_hr_audit_snapshot(NEW.organization_id);
 ELSIF NEW.template_id IS NOT NULL AND NEW.template_id<>'P6ONE_LEGACY_AUDIT_CAPTURE' AND (TG_OP='INSERT' OR OLD.template_snapshot IS NULL) THEN$fragment$);
  EXECUTE definition;

  -- Old project audits may predate frozen templates. They must still reject HR questions.
  definition := pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure);
  IF cardinality(string_to_array(definition, ' IF q.id IS NULL OR (a.template_snapshot')) <> 2 THEN
    RAISE EXCEPTION 'HR_AUDIT_QMS_RESPONSE_GUARD_BASELINE_CHANGED';
  END IF;
  definition := replace(definition,
    ' IF q.id IS NULL OR (a.template_snapshot', $fragment$
 IF a.project_id IS NOT NULL AND q.template_id='P6ONE_HR_AUDIT' THEN
  RAISE EXCEPTION 'AUDIT_QUESTION_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 IF q.id IS NULL OR (a.template_snapshot$fragment$);
  EXECUTE definition;
END
$guard$;

CREATE FUNCTION p6one_delivery.require_hr_audit_access(p_tenant uuid, p_write boolean)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $function$
BEGIN
  IF p_tenant IS NULL OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR p6one_session_read.require_active(true) IS NULL
    OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'quality','READ','tenant',NULL) IS NOT TRUE
    OR p6one_commercial.feature_entitled(p_tenant,'feature.quality_advanced') IS NOT TRUE
    OR p_write AND public.p6one_authorize(p_tenant,'quality','WRITE','tenant',NULL) IS NOT TRUE THEN
    RAISE EXCEPTION 'HR_AUDIT_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
END
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.require_hr_audit_access(uuid,boolean)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.p6one_hr_audit_read(p_tenant uuid, p_audit uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  result jsonb;
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  SELECT jsonb_build_object(
    'id', a.id, 'number', a.audit_number, 'title', a.audit_title, 'date', a.audit_date,
    'scope', a.audit_scope, 'stage', a.workflow_stage, 'status', a.status,
    'template', a.template_snapshot, 'assessment', a.assessment
  ) INTO result
  FROM public.project_audits a
  WHERE a.organization_id = p_tenant AND a.id = p_audit AND a.project_id IS NULL
    AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
  RETURN result;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_read(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_read(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_create(
  p_tenant uuid, p_audit uuid, p_title text, p_date date, p_scope text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  prior public.project_audits;
  title text := btrim(p_title);
  scope text := nullif(btrim(p_scope), '');
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, true);
  IF p_audit IS NULL OR title IS NULL OR length(title) NOT BETWEEN 1 AND 240
    OR p_date IS NULL OR NOT isfinite(p_date) OR length(scope) > 12000 THEN
    RAISE EXCEPTION 'HR_AUDIT_INVALID_DRAFT' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('hr-audit-draft:' || p_audit::text, 0));
  SELECT * INTO prior FROM public.project_audits a
  WHERE a.organization_id = p_tenant AND a.id = p_audit AND a.project_id IS NULL
    AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
  IF FOUND THEN
    IF (prior.audit_title, prior.audit_date, prior.audit_scope) IS DISTINCT FROM (title, p_date, scope) THEN
      RAISE EXCEPTION 'HR_AUDIT_DRAFT_CONFLICT' USING ERRCODE = '23505';
    END IF;
  ELSE
    INSERT INTO public.project_audits (
      id, organization_id, audit_number, audit_type, audit_date, audit_title, audit_scope,
      status, workflow_stage, template_id, template_version
    ) VALUES (
      p_audit, p_tenant, p6one_delivery.next_number(p_tenant,'audit'), 'internal', p_date, title, scope,
      'planned', 'planned', 'P6ONE_HR_AUDIT', 1
    );
  END IF;
  RETURN public.p6one_hr_audit_read(p_tenant, p_audit);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_create(uuid,uuid,text,date,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_create(uuid,uuid,text,date,text) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
