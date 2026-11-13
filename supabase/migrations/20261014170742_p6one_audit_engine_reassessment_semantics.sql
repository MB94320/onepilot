BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_assessment(uuid)'::regprocedure) INTO body;
 body:=replace(body,'SELECT q.*,r.answer,r.reevaluation_required FROM q LEFT JOIN',
 'SELECT q.*,r.answer,(coalesce(r.reevaluation_required,false) OR r.answer IN (''no'',''partial'') AND EXISTS(SELECT 1 FROM public.project_actions act WHERE act.organization_id=(SELECT organization_id FROM a) AND act.origin_type=''audit'' AND act.origin_id=p_audit AND act.source_entity_type=''audit_response'' AND act.source_entity_id=q.id AND act.archived_at IS NULL AND act.status IN (''done'',''completed'',''closed''))) reevaluation_required FROM q LEFT JOIN');
 EXECUTE body;
 SELECT pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure) INTO body;
 body:=replace(body,'NEW.reevaluation_required:=OLD.reevaluation_required OR NEW.answer IN (''no'',''partial'')','NEW.reevaluation_required:=OLD.reevaluation_required');
 body:=replace(body,'NEW.reevaluation_required:=NEW.answer IN (''no'',''partial'')','NEW.reevaluation_required:=false');
 EXECUTE body;
END $$;
COMMIT;
