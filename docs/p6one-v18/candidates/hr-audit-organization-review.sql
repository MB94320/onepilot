-- Additive QMS review of one recorded HR response. No approval or membership is granted here.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout = '5s';

DO $guard$
DECLARE
  definition text := pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure);
  anchor constant text := ' NEW.auditor_user_id:=actor;NEW.reviewed_at:=clock_timestamp();';
BEGIN
  IF cardinality(string_to_array(definition, anchor)) <> 2
    OR position('AUDIT_APPROVE_DENIED' IN definition) = 0
    OR position('AUDIT_REEVALUATION_PROOF_REQUIRED' IN definition) = 0
    OR NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy
      WHERE polrelid = 'public.project_audit_responses'::regclass
        AND polname = 'project_audit_responses_hr_direct_boundary' AND NOT polpermissive
    ) THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_QMS_PRECONDITION';
  END IF;
  EXECUTE replace(definition, anchor, $fragment$
 IF a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT' AND NEW.workflow_status='validated' THEN
  IF TG_OP<>'UPDATE' OR OLD.auditor_user_id IS NULL OR OLD.auditor_user_id=actor THEN
   RAISE EXCEPTION 'HR_AUDIT_REVIEW_INDEPENDENT' USING ERRCODE='42501';
  END IF;
  IF (NEW.answer,NEW.comment,NEW.evidence_reference,NEW.finding,NEW.nonconformity_id,NEW.owner_employee_id,NEW.archived_at)
    IS DISTINCT FROM
    (OLD.answer,OLD.comment,OLD.evidence_reference,OLD.finding,OLD.nonconformity_id,OLD.owner_employee_id,OLD.archived_at) THEN
   RAISE EXCEPTION 'HR_AUDIT_REVIEW_CANNOT_EDIT_ANSWER' USING ERRCODE='42501';
  END IF;
  NEW.auditor_user_id:=OLD.auditor_user_id;NEW.reviewed_at:=OLD.reviewed_at;
 ELSE
  NEW.auditor_user_id:=actor;NEW.reviewed_at:=clock_timestamp();
 END IF;$fragment$);
END
$guard$;

CREATE FUNCTION p6one_delivery.hr_audit_response_review_reason(r public.project_audit_responses)
RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
AS $function$
  SELECT CASE
    WHEN r.workflow_status = 'validated' THEN 'validated'
    WHEN r.auditor_user_id IS NULL OR r.auditor_user_id = auth.uid() THEN 'independence'
    WHEN r.workflow_status NOT IN ('treated','reserved') OR r.reevaluation_required IS TRUE THEN 'workflow'
    WHEN r.answer <> 'na' AND nullif(btrim(r.evidence_reference),'') IS NULL THEN 'evidence'
    WHEN r.answer IN ('no','partial') AND nullif(btrim(r.finding),'') IS NULL THEN 'finding'
    WHEN r.answer = 'na' AND nullif(btrim(r.comment),'') IS NULL THEN 'applicability'
    ELSE NULL END
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_response_review_reason(public.project_audit_responses)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.p6one_hr_audit_review_scope(p_tenant uuid, p_audit uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  audit public.project_audits;
  can_review boolean;
  results jsonb := '[]'::jsonb;
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, false);
  SELECT * INTO audit FROM public.project_audits a WHERE a.id = p_audit AND a.organization_id = p_tenant
    AND a.project_id IS NULL AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
  IF NOT FOUND THEN RETURN NULL; END IF;
  can_review := p6one_delivery.hr_audit_response_editable(audit)
    AND public.p6one_authorize(p_tenant,'quality','WRITE','tenant',NULL) IS TRUE
    AND public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL) IS TRUE
    AND has_function_privilege('authenticated','public.p6one_hr_audit_review_response(uuid,uuid,uuid,integer)','execute');
  IF can_review THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'questionId', r.question_id, 'revision', r.revision,
      'reason', p6one_delivery.hr_audit_response_review_reason(r)
    ) ORDER BY r.question_id),'[]'::jsonb) INTO results
    FROM public.project_audit_responses r WHERE r.audit_id = audit.id AND r.organization_id = p_tenant
      AND r.project_id IS NULL AND r.archived_at IS NULL AND r.workflow_status <> 'validated';
  END IF;
  RETURN jsonb_build_object('auditId', audit.id, 'canReview', can_review, 'questions', results);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_review_scope(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_review_scope(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_review_response(p_tenant uuid, p_audit uuid, p_question uuid, p_revision integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  audit public.project_audits;
  response public.project_audit_responses;
  reason text;
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, true);
  IF public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL) IS NOT TRUE THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_DENIED' USING ERRCODE='42501';
  END IF;
  IF p_question IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 999999999 THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_INVALID' USING ERRCODE='22023';
  END IF;

  -- Same ordering as the response editor: audit first, exact response second.
  SELECT * INTO audit FROM public.project_audits a WHERE a.id = p_audit AND a.organization_id = p_tenant
    AND a.project_id IS NULL AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
  IF p6one_delivery.hr_audit_response_editable(audit) IS NOT TRUE THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_STALE' USING ERRCODE='40001';
  END IF;

  SELECT * INTO response FROM public.project_audit_responses r WHERE r.audit_id = audit.id
    AND r.organization_id = p_tenant AND r.question_id = p_question AND r.project_id IS NULL
    AND r.archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_REVIEW_QUESTION_DENIED' USING ERRCODE='42501'; END IF;

  IF response.workflow_status = 'validated' AND response.validated_by = auth.uid()
    AND response.revision = p_revision + 1 THEN
    RETURN public.p6one_hr_audit_responses_read(p_tenant,p_audit);
  END IF;

  IF response.revision <> p_revision OR response.workflow_status = 'validated' THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_STALE' USING ERRCODE='40001';
  END IF;
  reason := p6one_delivery.hr_audit_response_review_reason(response);
  IF reason = 'independence' THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_INDEPENDENT' USING ERRCODE='42501';
  ELSIF reason IS NOT NULL THEN
    RAISE EXCEPTION 'HR_AUDIT_REVIEW_PREREQUISITE' USING ERRCODE='22023';
  END IF;

  -- The QMS trigger sets the reviewer/time, appends the prior revision and enforces evidence and action rules.
  UPDATE public.project_audit_responses SET workflow_status = 'validated', revision = revision + 1
  WHERE id = response.id;
  RETURN public.p6one_hr_audit_responses_read(p_tenant,p_audit);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_review_response(uuid,uuid,uuid,integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_review_response(uuid,uuid,uuid,integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
