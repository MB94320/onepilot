BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_source_refresh()'::regprocedure) INTO body;
 IF position('(OLD.source_entity_type=''audit'' AND a.id=OLD.source_entity_id));' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_REFRESH_ANCHOR_MISSING';END IF;
 body:=replace(body,'(OLD.source_entity_type=''audit'' AND a.id=OLD.source_entity_id));', '(OLD.source_entity_type=''audit'' AND a.id=OLD.source_entity_id) OR (a.template_id=''QUALITY_TARGET_P6ONE'' AND a.project_id=coalesce(NEW.project_id,OLD.project_id) AND (NEW.priority=''critical'' OR OLD.priority=''critical'')));');
 body:=replace(body,'SELECT array_agg(DISTINCT r.audit_id) INTO ids FROM public.project_audit_responses r WHERE r.organization_id=coalesce(NEW.organization_id,OLD.organization_id) AND r.nonconformity_id=coalesce(NEW.id,OLD.id);',
 'SELECT array_agg(DISTINCT a.id) INTO ids FROM public.project_audits a WHERE a.organization_id=coalesce(NEW.organization_id,OLD.organization_id) AND ((a.template_id=''QUALITY_TARGET_P6ONE'' AND a.project_id=coalesce(NEW.project_id,OLD.project_id)) OR EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=a.id AND r.organization_id=a.organization_id AND r.nonconformity_id=coalesce(NEW.id,OLD.id)));');
 EXECUTE body;
END $$;
COMMIT;
