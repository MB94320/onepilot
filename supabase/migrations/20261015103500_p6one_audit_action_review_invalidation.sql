BEGIN;
SET LOCAL ROLE postgres;
CREATE FUNCTION p6one_delivery.audit_action_review_invalidate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.origin_type='audit' AND NEW.source_entity_type='audit_response' THEN
  UPDATE public.project_audit_responses SET workflow_status='reevaluate',revision=revision+1
  WHERE audit_id=NEW.origin_id AND question_id=NEW.source_entity_id AND workflow_status='validated';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER p6_audit_action_review_invalidate AFTER INSERT OR UPDATE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_action_review_invalidate();
COMMIT;
