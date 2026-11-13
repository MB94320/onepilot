BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure) INTO body;
 IF position('IF NEW.revision<>OLD.revision+1' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_GUARD_ANCHOR_MISSING';END IF;
 body:=replace(body,'  IF NEW.revision<>OLD.revision+1',$insert$
  IF OLD.nonconformity_id IS NOT NULL AND NEW.nonconformity_id IS DISTINCT FROM OLD.nonconformity_id THEN RAISE EXCEPTION 'AUDIT_NC_LINK_IMMUTABLE';END IF;
  IF NEW.revision<>OLD.revision+1$insert$);
 EXECUTE body;
END $$;
RESET ROLE;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.action_project_source_guard()'::regprocedure) INTO body;
 IF position('IF source_type=''audit_response'' AND NOT EXISTS' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_ACTION_ANCHOR_MISSING';END IF;
 body:=replace(body,'  IF source_type=''audit_response'' AND NOT EXISTS',$insert$
  IF EXISTS(SELECT 1 FROM public.project_audits a WHERE a.id=CASE WHEN source_type='audit' THEN source_id ELSE NEW.origin_id END AND a.workflow_stage IN ('validated','closed')) THEN RAISE EXCEPTION 'AUDIT_VALIDATED_IMMUTABLE';END IF;
  IF NEW.archived_at IS NOT NULL AND (NEW.status<>'closed' OR NOT coalesce(NEW.closure_validated,false)) THEN RAISE EXCEPTION 'AUDIT_OPEN_ACTION_ARCHIVE_DENIED';END IF;
  IF source_type='audit_response' AND NOT EXISTS$insert$);
 EXECUTE body;
END $$;
COMMIT;
