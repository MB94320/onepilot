-- Additive local Audit engine. Existing tenant/feature/RBAC policies and ACLs are NOT changed.
BEGIN;
-- Use the existing internal owners; no persistent role/ACL changes.
SET LOCAL ROLE postgres;
ALTER TABLE public.project_audit_questions
 ADD COLUMN IF NOT EXISTS template_id text,
 ADD COLUMN IF NOT EXISTS template_version integer,
 ADD COLUMN IF NOT EXISTS mandatory boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS critical boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS source_reference text;
ALTER TABLE public.project_audits
 ADD COLUMN IF NOT EXISTS template_id text,
 ADD COLUMN IF NOT EXISTS template_version integer,
 ADD COLUMN IF NOT EXISTS template_snapshot jsonb,
 ADD COLUMN IF NOT EXISTS assessment jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS workflow_stage text NOT NULL DEFAULT 'planned',
 ADD COLUMN IF NOT EXISTS validated_by uuid,
 ADD COLUMN IF NOT EXISTS validated_at timestamptz,
 ADD COLUMN IF NOT EXISTS closed_by uuid,
 ADD COLUMN IF NOT EXISTS closed_at timestamptz;
ALTER TABLE public.project_audit_responses
 ADD COLUMN IF NOT EXISTS finding text,
 ADD COLUMN IF NOT EXISTS nonconformity_id uuid REFERENCES public.project_nonconformities(id),
 ADD COLUMN IF NOT EXISTS owner_employee_id uuid REFERENCES public.hr_employees(id),
 ADD COLUMN IF NOT EXISTS auditor_user_id uuid,
 ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
 ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS assessment_history jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN IF NOT EXISTS reevaluation_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.project_audit_responses DROP CONSTRAINT project_audit_responses_answer_check;
ALTER TABLE public.project_audit_responses ADD CONSTRAINT project_audit_responses_answer_check CHECK(answer IN ('yes','partial','no','na'));

-- Private invoker helper; default owner-only function ACL is retained (no grants).
CREATE OR REPLACE FUNCTION p6one_delivery.audit_assessment(p_audit uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
WITH a AS (SELECT * FROM public.project_audits WHERE id=p_audit),
q AS (
 SELECT (item->>'id')::uuid id, (item->>'theme_id')::uuid theme_id,(item->>'weight')::numeric weight,
 coalesce((item->>'mandatory')::boolean,true) mandatory,coalesce((item->>'critical')::boolean,false) critical
 FROM a,jsonb_array_elements(a.template_snapshot->'questions') item
 UNION ALL
 SELECT q.id,q.theme_id,q.weight,q.mandatory,q.critical FROM a
 JOIN public.project_audit_themes t ON t.organization_id=a.organization_id AND t.audit_scope=CASE WHEN a.audit_type='avv' THEN 'avv' ELSE 'delivery' END AND t.archived_at IS NULL
 JOIN public.project_audit_questions q ON q.theme_id=t.id AND q.organization_id=a.organization_id AND q.archived_at IS NULL
 WHERE a.template_snapshot IS NULL AND q.template_id IS NULL
), rows AS (
 SELECT q.*,r.answer,(coalesce(r.reevaluation_required,false) OR r.answer IN ('no','partial') AND EXISTS(SELECT 1 FROM public.project_actions act WHERE act.organization_id=(SELECT organization_id FROM a) AND act.origin_type='audit' AND act.origin_id=p_audit AND act.source_entity_type='audit_response' AND act.source_entity_id=q.id AND act.archived_at IS NULL AND act.status IN ('done','completed','closed'))) reevaluation_required FROM q LEFT JOIN public.project_audit_responses r
 ON r.question_id=q.id AND r.audit_id=p_audit AND r.organization_id=(SELECT organization_id FROM a) AND r.archived_at IS NULL
), totals AS (
 SELECT count(*) total,count(answer) answered,count(*) FILTER(WHERE answer='na') na,
 count(*) FILTER(WHERE mandatory AND answer IS NULL) missing,
 count(*) FILTER(WHERE weight IS NULL OR weight<=0) invalid,
 count(*) FILTER(WHERE answer='yes') compliant,count(*) FILTER(WHERE answer='partial') partial,count(*) FILTER(WHERE answer='no') nonconform,
 count(*) FILTER(WHERE critical AND answer IN ('no','partial')) critical_questions,
 count(*) FILTER(WHERE reevaluation_required) reevaluations,
 sum(weight * CASE answer WHEN 'yes' THEN 1 WHEN 'partial' THEN 0.5 ELSE 0 END) FILTER(WHERE answer<>'na') / nullif(sum(weight) FILTER(WHERE answer<>'na'),0)*100 provisional
 FROM rows
), acts AS (
 SELECT act.* FROM a JOIN public.project_actions act ON act.organization_id=a.organization_id AND act.project_id=a.project_id AND act.archived_at IS NULL
 WHERE (act.origin_type='audit' AND act.origin_id=a.id) OR (act.source_entity_type='audit' AND act.source_entity_id=a.id)
), nc AS (
 SELECT DISTINCT nc.* FROM a JOIN public.project_audit_responses r ON r.audit_id=a.id AND r.organization_id=a.organization_id AND r.archived_at IS NULL
 JOIN public.project_nonconformities nc ON nc.id=r.nonconformity_id AND nc.organization_id=a.organization_id AND nc.project_id=a.project_id AND nc.archived_at IS NULL
), blockers AS (
 SELECT (SELECT count(*) FROM acts WHERE priority='critical' AND (status<>'closed' OR NOT coalesce(closure_validated,false))) critical_actions,
 (SELECT count(*) FROM acts WHERE action_category IN ('corrective','recurrence_prevention') AND (effectiveness_status IS DISTINCT FROM 'effective' OR effectiveness_review_date IS NULL OR nullif(btrim(actual_result),'') IS NULL)) ineffective,
 (SELECT count(*) FROM acts WHERE status<>'closed' OR NOT coalesce(closure_validated,false)) open_actions,
 (SELECT count(*) FROM acts WHERE status<>'closed' AND coalesce(replanned_due_date,due_date)<current_date) overdue_actions,
 (SELECT count(*) FROM acts WHERE effectiveness_status='effective' AND effectiveness_review_date IS NOT NULL AND nullif(btrim(actual_result),'') IS NOT NULL) effective_actions,
 (SELECT count(*) FROM nc WHERE severity IN ('major','critical') AND status NOT IN ('closed','completed')) major_nc,
 (SELECT count(*) FROM nc WHERE severity='minor' AND status NOT IN ('closed','completed')) minor_nc
), decision AS (
 SELECT totals.*,blockers.*,
 CASE WHEN invalid>0 THEN 'invalid' WHEN total=0 THEN 'not_assessed' WHEN missing>0 THEN 'incomplete'
 WHEN critical_questions+critical_actions+major_nc+ineffective+reevaluations>0 THEN 'blocked'
 WHEN answered=na AND answered>0 THEN 'non_applicable'
 WHEN provisional>=80 THEN 'conform' WHEN provisional>=65 THEN 'partial' ELSE 'nonconform' END state
 FROM totals CROSS JOIN blockers
)
SELECT jsonb_build_object('state',state,'total',total,'answered',answered,'nonApplicableCount',na,'unanswered',total-answered,
 'applicable',total-na,'missingMandatory',missing,'compliant',compliant,'partial',partial,'nonCompliant',nonconform,
 'completion',CASE WHEN total>0 THEN answered::numeric/total*100 END,
 'provisionalScore',CASE WHEN invalid=0 THEN provisional END,'score',CASE WHEN invalid=0 AND missing=0 AND total>0 THEN provisional END,
 'criticalQuestions',critical_questions,'criticalActions',critical_actions,'majorNcs',major_nc,'minorNcs',minor_nc,
 'unverifiedEffectiveness',ineffective,'reevaluations',reevaluations,'openActions',open_actions,'overdueActions',overdue_actions,'effectiveActions',effective_actions,
 'closureAllowed',state='conform' AND open_actions=0 AND major_nc+minor_nc=0) FROM decision;
$$;

CREATE OR REPLACE FUNCTION p6one_delivery.audit_record_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE snapshot jsonb; result jsonb; actor uuid:=auth.uid(); state text;
BEGIN
 IF actor IS NULL AND (current_setting('role',true) IN ('anon','authenticated') OR coalesce(current_setting('request.jwt.claims',true),'{}')::jsonb->>'role' IN ('anon','authenticated')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF actor IS NOT NULL AND (NOT public.p6one_authorize(NEW.organization_id,'quality','WRITE') OR NOT p6one_commercial.feature_entitled(NEW.organization_id,'feature.quality_advanced')) THEN RAISE EXCEPTION 'AUDIT_WRITE_DENIED' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.project_projects p WHERE p.id=NEW.project_id AND p.organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'AUDIT_PROJECT_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.organization_id,NEW.project_id) IS DISTINCT FROM (OLD.organization_id,OLD.project_id) THEN RAISE EXCEPTION 'AUDIT_SCOPE_IMMUTABLE';END IF;
  IF OLD.workflow_stage IN ('validated','closed') AND (to_jsonb(NEW)-ARRAY['updated_at','assessment','overall_score','previous_score','decision','checklist_status','action_plan_required','action_plan_status','workflow_stage','status','closed_at','closed_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['updated_at','assessment','overall_score','previous_score','decision','checklist_status','action_plan_required','action_plan_status','workflow_stage','status','closed_at','closed_by']) THEN RAISE EXCEPTION 'AUDIT_VALIDATED_IMMUTABLE';END IF;
  IF OLD.workflow_stage='closed' AND (NEW.workflow_stage,NEW.status,NEW.archived_at) IS DISTINCT FROM (OLD.workflow_stage,OLD.status,OLD.archived_at) THEN RAISE EXCEPTION 'AUDIT_CLOSED_IMMUTABLE';END IF;
  IF OLD.workflow_stage='validated' AND NEW.workflow_stage NOT IN ('validated','closed') THEN RAISE EXCEPTION 'AUDIT_VALIDATED_IMMUTABLE';END IF;
  IF OLD.template_snapshot IS NOT NULL AND (NEW.template_id,NEW.template_version,NEW.template_snapshot) IS DISTINCT FROM (OLD.template_id,OLD.template_version,OLD.template_snapshot) THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_IMMUTABLE';END IF;
  IF OLD.template_snapshot IS NULL AND NEW.template_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=OLD.id) THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_ALREADY_STARTED';END IF;
 END IF;
 IF NEW.template_id IS NOT NULL AND (TG_OP='INSERT' OR OLD.template_snapshot IS NULL) THEN
  IF NEW.template_id<>'QUALITY_TARGET_P6ONE' OR NEW.template_version<>1 THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_UNAVAILABLE';END IF;
  SELECT jsonb_build_object('id',NEW.template_id,'version',NEW.template_version,'partialWeight',0.5,'conformThreshold',80,'partialThreshold',65,
   'themes',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.display_order) FROM public.project_audit_themes t WHERE t.id IN (SELECT q.theme_id FROM public.project_audit_questions q WHERE q.organization_id=NEW.organization_id AND q.template_id=NEW.template_id AND q.template_version=NEW.template_version AND q.archived_at IS NULL)),'[]'),
   'questions',coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.question_order),'[]')) INTO snapshot
   FROM public.project_audit_questions q WHERE q.organization_id=NEW.organization_id AND q.template_id=NEW.template_id AND q.template_version=NEW.template_version AND q.archived_at IS NULL;
  IF jsonb_array_length(snapshot->'themes')<>22 OR jsonb_array_length(snapshot->'questions')<>175 THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_INCOMPLETE';END IF;
  NEW.template_snapshot:=snapshot;
 END IF;
 IF NEW.workflow_stage NOT IN ('planned','prepared','auditing','findings','action_plan','verification','reevaluation','validated','closed') THEN RAISE EXCEPTION 'AUDIT_WORKFLOW_INVALID';END IF;
 result:=p6one_delivery.audit_assessment(NEW.id);state:=result->>'state';
 NEW.assessment:=result;NEW.overall_score:=(result->>'score')::numeric;
 NEW.decision:=CASE state WHEN 'conform' THEN 'Conforme' WHEN 'partial' THEN 'Partiellement conforme' WHEN 'nonconform' THEN 'Non conforme' WHEN 'incomplete' THEN 'Évaluation incomplète' WHEN 'non_applicable' THEN 'Non applicable' WHEN 'blocked' THEN 'Sous réserve / bloquée' ELSE 'Non évaluée' END;
 NEW.checklist_status:=CASE WHEN (result->>'answered')::integer=0 THEN 'not_started' WHEN (result->>'missingMandatory')::integer>0 THEN 'in_progress' ELSE 'completed' END;
 NEW.action_plan_required:=(result->>'nonCompliant')::integer+(result->>'partial')::integer>0;
 NEW.action_plan_status:=CASE WHEN (result->>'openActions')::integer>0 THEN 'open' WHEN NEW.action_plan_required THEN 'verification' ELSE 'not_required' END;
 IF NEW.workflow_stage IN ('validated','closed') AND (TG_OP='INSERT' OR NEW.workflow_stage IS DISTINCT FROM OLD.workflow_stage) THEN
  IF actor IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'quality','APPROVE') THEN RAISE EXCEPTION 'AUDIT_APPROVE_DENIED' USING ERRCODE='42501';END IF;
  IF NOT coalesce((result->>'closureAllowed')::boolean,false) THEN RAISE EXCEPTION 'AUDIT_CLOSURE_BLOCKED';END IF;
  IF NEW.workflow_stage='validated' THEN NEW.validated_by:=actor;NEW.validated_at:=clock_timestamp();
  ELSE IF OLD.workflow_stage<>'validated' THEN RAISE EXCEPTION 'AUDIT_VALIDATION_REQUIRED';END IF;NEW.closed_by:=actor;NEW.closed_at:=clock_timestamp();NEW.status:='completed';END IF;
 ELSIF TG_OP='UPDATE' AND NEW.status='completed' AND OLD.status<>'completed' THEN RAISE EXCEPTION 'AUDIT_VALIDATION_REQUIRED';END IF;
 IF TG_OP='UPDATE' AND OLD.validated_at IS NOT NULL THEN NEW.validated_at:=OLD.validated_at;NEW.validated_by:=OLD.validated_by;END IF;
 IF NEW.workflow_stage NOT IN ('validated','closed') THEN NEW.validated_at:=NULL;NEW.validated_by:=NULL;NEW.closed_at:=NULL;NEW.closed_by:=NULL;END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION p6one_delivery.audit_response_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.project_audits; q public.project_audit_questions; actor uuid:=auth.uid(); old_value jsonb;
BEGIN
 IF actor IS NULL AND (current_setting('role',true) IN ('anon','authenticated') OR coalesce(current_setting('request.jwt.claims',true),'{}')::jsonb->>'role' IN ('anon','authenticated')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT * INTO a FROM public.project_audits WHERE id=coalesce(NEW.audit_id,OLD.audit_id) FOR UPDATE;
 IF actor IS NOT NULL AND (NOT public.p6one_authorize(a.organization_id,'quality','WRITE') OR NOT p6one_commercial.feature_entitled(a.organization_id,'feature.quality_advanced')) THEN RAISE EXCEPTION 'AUDIT_WRITE_DENIED' USING ERRCODE='42501';END IF;
 IF a.workflow_stage IN ('validated','closed') THEN RAISE EXCEPTION 'AUDIT_VALIDATED_IMMUTABLE';END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'AUDIT_HISTORY_DELETE_DENIED';END IF;
 IF (NEW.organization_id,NEW.project_id) IS DISTINCT FROM (a.organization_id,a.project_id) THEN RAISE EXCEPTION 'AUDIT_RESPONSE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 SELECT * INTO q FROM public.project_audit_questions WHERE id=NEW.question_id AND organization_id=a.organization_id AND theme_id=NEW.theme_id;
 IF q.id IS NULL OR (a.template_snapshot IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(a.template_snapshot->'questions') item WHERE item->>'id'=q.id::text)) THEN RAISE EXCEPTION 'AUDIT_QUESTION_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.nonconformity_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_nonconformities nc WHERE nc.id=NEW.nonconformity_id AND nc.organization_id=a.organization_id AND nc.project_id=a.project_id) THEN RAISE EXCEPTION 'AUDIT_NC_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.owner_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees e WHERE e.id=NEW.owner_employee_id AND e.organization_id=a.organization_id) THEN RAISE EXCEPTION 'AUDIT_OWNER_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.answer='na' AND nullif(btrim(NEW.comment),'') IS NULL THEN RAISE EXCEPTION 'AUDIT_NA_JUSTIFICATION_REQUIRED';END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.organization_id,NEW.project_id,NEW.audit_id,NEW.question_id,NEW.theme_id) IS DISTINCT FROM (OLD.organization_id,OLD.project_id,OLD.audit_id,OLD.question_id,OLD.theme_id) THEN RAISE EXCEPTION 'AUDIT_RESPONSE_SOURCE_IMMUTABLE';END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'AUDIT_RESPONSE_STALE';END IF;
  IF OLD.answer IN ('no','partial') AND NEW.answer='yes' THEN
   IF actor IS NULL OR NOT public.p6one_authorize(a.organization_id,'quality','APPROVE') THEN RAISE EXCEPTION 'AUDIT_REEVALUATION_APPROVE_DENIED' USING ERRCODE='42501';END IF;
   IF nullif(btrim(NEW.evidence_reference),'') IS NULL THEN RAISE EXCEPTION 'AUDIT_REEVALUATION_PROOF_REQUIRED';END IF;
   IF EXISTS(SELECT 1 FROM public.project_actions act WHERE act.organization_id=a.organization_id AND act.origin_id=a.id AND act.source_entity_type='audit_response' AND act.source_entity_id=q.id AND act.archived_at IS NULL AND (act.status<>'closed' OR NOT coalesce(act.closure_validated,false) OR act.action_category IN ('corrective','recurrence_prevention') AND (act.effectiveness_status IS DISTINCT FROM 'effective' OR act.effectiveness_review_date IS NULL OR nullif(btrim(act.actual_result),'') IS NULL))) THEN RAISE EXCEPTION 'AUDIT_TREATMENT_NOT_VERIFIED';END IF;
   NEW.reevaluation_required:=false;
  ELSE NEW.reevaluation_required:=OLD.reevaluation_required;END IF;
  old_value:=to_jsonb(OLD)-'assessment_history';
  NEW.assessment_history:=OLD.assessment_history||jsonb_build_array(old_value);
 ELSE NEW.revision:=1;NEW.assessment_history:='[]';NEW.reevaluation_required:=false;END IF;
 NEW.score:=CASE NEW.answer WHEN 'yes' THEN 100 WHEN 'partial' THEN 50 WHEN 'no' THEN 0 ELSE NULL END;
 NEW.auditor_user_id:=actor;NEW.reviewed_at:=clock_timestamp();
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION p6one_delivery.audit_template_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP IN ('UPDATE','DELETE') AND EXISTS(SELECT 1 FROM public.project_audits a WHERE a.organization_id=OLD.organization_id AND a.template_snapshot IS NOT NULL AND (EXISTS(SELECT 1 FROM jsonb_array_elements(a.template_snapshot->'questions') item WHERE item->>'id'=OLD.id::text) OR EXISTS(SELECT 1 FROM jsonb_array_elements(a.template_snapshot->'themes') item WHERE item->>'id'=OLD.id::text))) THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_VERSION_IMMUTABLE';END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER p6_audit_record_guard BEFORE INSERT OR UPDATE ON public.project_audits FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_record_guard();
CREATE TRIGGER p6_audit_response_guard BEFORE INSERT OR UPDATE OR DELETE ON public.project_audit_responses FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_response_guard();
CREATE TRIGGER p6_audit_question_version_guard BEFORE UPDATE OR DELETE ON public.project_audit_questions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_template_guard();
CREATE TRIGGER p6_audit_theme_version_guard BEFORE UPDATE OR DELETE ON public.project_audit_themes FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_template_guard();
CREATE TRIGGER audit_p6_audits AFTER INSERT OR UPDATE OR DELETE ON public.project_audits FOR EACH ROW EXECUTE FUNCTION public.log_project_audit_event();
CREATE TRIGGER audit_p6_audit_responses AFTER INSERT OR UPDATE OR DELETE ON public.project_audit_responses FOR EACH ROW EXECUTE FUNCTION public.log_project_audit_event();

-- Preserve the existing RPC signature, owner and ACL. Calculation now runs in the guarded row trigger.
CREATE OR REPLACE FUNCTION public.refresh_project_audit_score(target_audit_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE tenant uuid;
BEGIN
 SELECT organization_id INTO tenant FROM public.project_audits WHERE id=target_audit_id;
 IF tenant IS NULL THEN RETURN;END IF;
 IF auth.uid() IS NULL AND (current_setting('role',true) IN ('anon','authenticated') OR coalesce(current_setting('request.jwt.claims',true),'{}')::jsonb->>'role' IN ('anon','authenticated')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF auth.uid() IS NOT NULL AND (NOT p6one_commercial.feature_entitled(tenant,'feature.quality_advanced') OR NOT public.p6one_authorize(tenant,'quality','WRITE')) THEN RAISE EXCEPTION 'AUDIT_WRITE_DENIED' USING ERRCODE='42501';END IF;
 UPDATE public.project_audits SET updated_at=clock_timestamp() WHERE id=target_audit_id;
END $$;

RESET ROLE;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.action_project_source_guard()'::regprocedure) INTO body;
 IF position('IF source_type NOT IN' IN body)=0 THEN RAISE EXCEPTION 'ACTION_GUARD_ANCHOR_MISSING';END IF;
 body:=replace(body,' IF source_type NOT IN', $insert$
 IF source_type IN ('audit','audit_response') THEN
  IF NEW.project_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.project_audits a WHERE a.id=CASE WHEN source_type='audit' THEN source_id ELSE NEW.origin_id END AND a.organization_id=NEW.organization_id AND a.project_id=NEW.project_id AND a.archived_at IS NULL) THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
  IF source_type='audit_response' AND NOT EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=NEW.origin_id AND r.question_id=source_id AND r.organization_id=NEW.organization_id AND r.project_id=NEW.project_id AND r.archived_at IS NULL) THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
  IF NEW.status IN ('done','completed','closed') AND coalesce(nullif(btrim(NEW.proof_reference),''),nullif(btrim(NEW.evidence_url),'')) IS NULL THEN RAISE EXCEPTION 'QUALITY_ACTION_PROOF_REQUIRED';END IF;
  RETURN NEW;
 END IF;
 IF source_type NOT IN$insert$);
 EXECUTE body;
END $$;
COMMIT;
