BEGIN;
SET LOCAL ROLE postgres;
CREATE OR REPLACE FUNCTION p6one_delivery.audit_source_refresh() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target uuid;ids uuid[];
BEGIN
 IF TG_TABLE_NAME='project_audits' THEN
  PERFORM public.refresh_project_audit_score(NEW.id);RETURN NULL;
 ELSIF TG_TABLE_NAME='project_actions' THEN
  SELECT array_agg(DISTINCT id) INTO ids FROM public.project_audits a WHERE
   a.organization_id=coalesce(NEW.organization_id,OLD.organization_id) AND
   ((NEW.origin_type='audit' AND a.id=NEW.origin_id) OR (OLD.origin_type='audit' AND a.id=OLD.origin_id) OR
    (NEW.source_entity_type='audit' AND a.id=NEW.source_entity_id) OR (OLD.source_entity_type='audit' AND a.id=OLD.source_entity_id));
 ELSE
  SELECT array_agg(DISTINCT r.audit_id) INTO ids FROM public.project_audit_responses r WHERE r.organization_id=coalesce(NEW.organization_id,OLD.organization_id) AND r.nonconformity_id=coalesce(NEW.id,OLD.id);
 END IF;
 FOREACH target IN ARRAY coalesce(ids,ARRAY[]::uuid[]) LOOP PERFORM public.refresh_project_audit_score(target);END LOOP;
 RETURN NULL;
END $$;
CREATE TRIGGER p6_audit_snapshot_initial_refresh AFTER INSERT ON public.project_audits FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_source_refresh();
CREATE TRIGGER p6_audit_action_state_refresh AFTER INSERT OR UPDATE OR DELETE ON public.project_actions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_source_refresh();
CREATE TRIGGER p6_audit_nc_state_refresh AFTER UPDATE OR DELETE ON public.project_nonconformities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_source_refresh();
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 IF position('IF OLD.template_snapshot IS NULL' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_GUARD_ANCHOR_MISSING';END IF;
 body:=replace(body,'  IF OLD.template_snapshot IS NULL',$insert$
  IF NEW.audit_type IS DISTINCT FROM OLD.audit_type AND EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=OLD.id) THEN RAISE EXCEPTION 'AUDIT_TYPE_ALREADY_STARTED';END IF;
  IF OLD.template_snapshot IS NULL$insert$);
 EXECUTE body;
END $$;
COMMIT;
