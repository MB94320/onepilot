BEGIN;
ALTER TABLE public.project_audit_responses
 ADD COLUMN IF NOT EXISTS workflow_status text NOT NULL DEFAULT 'treated',
 ADD COLUMN IF NOT EXISTS validated_by uuid,
 ADD COLUMN IF NOT EXISTS validated_at timestamptz;
ALTER TABLE public.project_audits
 ADD COLUMN IF NOT EXISTS theme_reviews jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS theme_review_history jsonb NOT NULL DEFAULT '[]';
SET LOCAL ROLE postgres;

-- Reassessment includes an improvement to Partial and a later exclusion as NA.
-- None of these paths can silently remove an initial nonconformity.
DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure) INTO body;
 IF position('IF OLD.answer IN (''no'',''partial'') AND NEW.answer=''yes'' THEN' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_REASSESSMENT_ANCHOR_MISSING';END IF;
 body:=replace(body,'IF OLD.answer IN (''no'',''partial'') AND NEW.answer=''yes'' THEN',
  'IF (OLD.answer=''no'' AND NEW.answer IN (''partial'',''yes'',''na'')) OR (OLD.answer=''partial'' AND NEW.answer IN (''yes'',''na'')) THEN');
 body:=replace(body,' NEW.auditor_user_id:=actor;NEW.reviewed_at:=clock_timestamp();',$guard$
 IF NEW.workflow_status NOT IN ('in_progress','treated','reserved','reevaluate','validated') THEN RAISE EXCEPTION 'AUDIT_QUESTION_STATUS_INVALID';END IF;
 IF NEW.workflow_status='validated' THEN
  IF actor IS NULL OR NOT public.p6one_authorize(a.organization_id,'quality','APPROVE') THEN RAISE EXCEPTION 'AUDIT_APPROVE_DENIED' USING ERRCODE='42501';END IF;
  IF NEW.answer<>'na' AND nullif(btrim(NEW.evidence_reference),'') IS NULL THEN RAISE EXCEPTION 'AUDIT_REEVALUATION_PROOF_REQUIRED';END IF;
  IF NEW.answer IN ('no','partial') AND nullif(btrim(NEW.finding),'') IS NULL THEN RAISE EXCEPTION 'AUDIT_FINDING_REQUIRED';END IF;
  IF EXISTS(SELECT 1 FROM public.project_actions act WHERE act.organization_id=a.organization_id AND act.origin_id=a.id AND act.source_entity_type='audit_response' AND act.source_entity_id=q.id AND act.archived_at IS NULL AND (act.status<>'closed' OR NOT coalesce(act.closure_validated,false) OR act.action_category IN ('corrective','recurrence_prevention') AND (act.effectiveness_status IS DISTINCT FROM 'effective' OR act.effectiveness_review_date IS NULL OR nullif(btrim(act.actual_result),'') IS NULL))) THEN RAISE EXCEPTION 'AUDIT_TREATMENT_NOT_VERIFIED';END IF;
  NEW.validated_by:=actor;NEW.validated_at:=clock_timestamp();
 ELSE NEW.validated_by:=NULL;NEW.validated_at:=NULL;END IF;
 NEW.auditor_user_id:=actor;NEW.reviewed_at:=clock_timestamp();$guard$);
 EXECUTE body;
END $$;

DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 body:=replace(body,' IF NEW.workflow_stage NOT IN (',$guard$
 IF jsonb_typeof(NEW.theme_reviews)<>'object' THEN RAISE EXCEPTION 'AUDIT_THEME_REVIEW_INVALID';END IF;
 IF TG_OP='INSERT' THEN NEW.theme_reviews:='{}';NEW.theme_review_history:='[]';
 ELSIF NEW.theme_reviews IS DISTINCT FROM OLD.theme_reviews THEN
  IF EXISTS(SELECT 1 FROM jsonb_each(NEW.theme_reviews) r WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.template_snapshot->'themes') t WHERE t->>'id'=r.key) OR r.value->>'status'<>'validated') THEN RAISE EXCEPTION 'AUDIT_THEME_REVIEW_INVALID';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(NEW.theme_reviews) r WHERE r.value IS DISTINCT FROM OLD.theme_reviews->r.key) THEN
   IF actor IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'quality','APPROVE') THEN RAISE EXCEPTION 'AUDIT_APPROVE_DENIED' USING ERRCODE='42501';END IF;
   IF EXISTS(SELECT 1 FROM jsonb_each(NEW.theme_reviews) r CROSS JOIN LATERAL jsonb_array_elements(NEW.template_snapshot->'questions') q WHERE r.value IS DISTINCT FROM OLD.theme_reviews->r.key AND q->>'theme_id'=r.key AND NOT EXISTS(SELECT 1 FROM public.project_audit_responses a WHERE a.audit_id=NEW.id AND a.question_id=(q->>'id')::uuid AND a.workflow_status='validated' AND a.validated_by IS NOT NULL AND a.archived_at IS NULL)) THEN RAISE EXCEPTION 'AUDIT_THEME_QUESTIONS_NOT_VALIDATED';END IF;
   SELECT coalesce(jsonb_object_agg(r.key,CASE WHEN r.value IS DISTINCT FROM OLD.theme_reviews->r.key THEN jsonb_build_object('status','validated','actor',actor,'date',clock_timestamp()) ELSE r.value END),'{}') INTO NEW.theme_reviews FROM jsonb_each(NEW.theme_reviews) r;
  END IF;
  NEW.theme_review_history:=OLD.theme_review_history||jsonb_build_array(jsonb_build_object('reviews',OLD.theme_reviews,'actor',actor,'date',clock_timestamp()));
 ELSE NEW.theme_review_history:=OLD.theme_review_history;END IF;
 IF NEW.template_snapshot IS NOT NULL AND NEW.workflow_stage IN ('validated','closed') AND EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.template_snapshot->'themes') t WHERE NEW.theme_reviews->(t->>'id')->>'status' IS DISTINCT FROM 'validated') THEN RAISE EXCEPTION 'AUDIT_THEMES_NOT_VALIDATED';END IF;
 IF NEW.workflow_stage NOT IN ($guard$);
 EXECUTE body;
END $$;

CREATE FUNCTION p6one_delivery.audit_theme_review_invalidate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE public.project_audits SET theme_reviews=theme_reviews-NEW.theme_id::text
 WHERE id=NEW.audit_id AND theme_reviews ? NEW.theme_id::text;
 RETURN NEW;
END $$;
CREATE TRIGGER p6_audit_theme_review_invalidate AFTER INSERT OR UPDATE ON public.project_audit_responses FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_theme_review_invalidate();

CREATE FUNCTION p6one_delivery.audit_action_history_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.origin_type='audit' OR OLD.source_entity_type IN ('audit','audit_response') THEN RAISE EXCEPTION 'AUDIT_ACTION_HISTORY_DELETE_DENIED';END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER p6_audit_action_history_guard BEFORE DELETE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_action_history_guard();
COMMIT;
