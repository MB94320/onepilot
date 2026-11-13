BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_source_refresh()'::regprocedure) INTO body;
 IF position('OR OLD.origin_type=''nonconformity'')));' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_NC_REFRESH_ANCHOR_MISSING';END IF;
 body:=replace(body,'OR OLD.origin_type=''nonconformity'')));',
  'OR OLD.origin_type=''nonconformity'')) OR EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=a.id AND r.organization_id=a.organization_id AND r.archived_at IS NULL AND r.nonconformity_id IS NOT NULL AND ((NEW.source_entity_type=''nonconformity'' AND r.nonconformity_id=NEW.source_entity_id) OR (NEW.origin_type=''nonconformity'' AND r.nonconformity_id=NEW.origin_id) OR (OLD.source_entity_type=''nonconformity'' AND r.nonconformity_id=OLD.source_entity_id) OR (OLD.origin_type=''nonconformity'' AND r.nonconformity_id=OLD.origin_id))));');
 EXECUTE body;
END $$;
COMMIT;
