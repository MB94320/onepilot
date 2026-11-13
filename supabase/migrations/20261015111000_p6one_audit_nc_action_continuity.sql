BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_assessment(uuid)'::regprocedure) INTO body;
 IF position('act.origin_id=p_audit AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_NC_ACTION_ASSESSMENT_ANCHOR_MISSING';END IF;
 body:=replace(body,'act.origin_type=''audit'' AND act.origin_id=p_audit AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id',
  '((act.origin_type=''audit'' AND act.origin_id=p_audit AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id) OR (r.nonconformity_id IS NOT NULL AND ((act.source_entity_type=''nonconformity'' AND act.source_entity_id=r.nonconformity_id) OR (act.origin_type=''nonconformity'' AND act.origin_id=r.nonconformity_id))))');
 body:=replace(body,'OR (a.template_id=''QUALITY_TARGET_P6ONE'' AND act.priority=''critical'')',
  'OR (a.template_id=''QUALITY_TARGET_P6ONE'' AND act.priority=''critical'') OR EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=a.id AND r.archived_at IS NULL AND r.nonconformity_id IS NOT NULL AND ((act.source_entity_type=''nonconformity'' AND act.source_entity_id=r.nonconformity_id) OR (act.origin_type=''nonconformity'' AND act.origin_id=r.nonconformity_id)))');
 EXECUTE body;
 SELECT pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure) INTO body;
 IF position('act.origin_id=a.id AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_NC_ACTION_GUARD_ANCHOR_MISSING';END IF;
 body:=replace(body,'act.origin_id=a.id AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id',
  '((act.origin_type=''audit'' AND act.origin_id=a.id AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id) OR (NEW.nonconformity_id IS NOT NULL AND ((act.source_entity_type=''nonconformity'' AND act.source_entity_id=NEW.nonconformity_id) OR (act.origin_type=''nonconformity'' AND act.origin_id=NEW.nonconformity_id))))');
 EXECUTE body;
 SELECT pg_get_functiondef('p6one_delivery.audit_source_refresh()'::regprocedure) INTO body;
 body:=replace(body,'(NEW.priority=''critical'' OR OLD.priority=''critical'')',
  '(NEW.priority=''critical'' OR OLD.priority=''critical'' OR NEW.source_entity_type=''nonconformity'' OR NEW.origin_type=''nonconformity'' OR OLD.source_entity_type=''nonconformity'' OR OLD.origin_type=''nonconformity'')');
 EXECUTE body;
END $$;
CREATE OR REPLACE FUNCTION p6one_delivery.audit_action_review_invalidate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE public.project_audit_responses r SET workflow_status='reevaluate',revision=revision+1
 WHERE r.organization_id=NEW.organization_id AND r.project_id=NEW.project_id AND r.workflow_status='validated'
 AND ((NEW.origin_type='audit' AND NEW.origin_id=r.audit_id AND NEW.source_entity_type='audit_response' AND NEW.source_entity_id=r.question_id)
 OR (r.nonconformity_id IS NOT NULL AND ((NEW.source_entity_type='nonconformity' AND NEW.source_entity_id=r.nonconformity_id) OR (NEW.origin_type='nonconformity' AND NEW.origin_id=r.nonconformity_id))));
 RETURN NEW;
END $$;
COMMIT;
