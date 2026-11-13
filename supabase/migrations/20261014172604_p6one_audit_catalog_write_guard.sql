BEGIN;
SET LOCAL ROLE postgres;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_template_guard()'::regprocedure) INTO body;
 body:=replace(body,'BEGIN',$insert$BEGIN
 IF auth.uid() IS NULL AND (current_setting('role',true) IN ('anon','authenticated') OR coalesce(current_setting('request.jwt.claims',true),'{}')::jsonb->>'role' IN ('anon','authenticated')) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 IF auth.uid() IS NOT NULL AND (NOT public.p6one_authorize(coalesce(NEW.organization_id,OLD.organization_id),'quality','WRITE') OR NOT p6one_commercial.feature_entitled(coalesce(NEW.organization_id,OLD.organization_id),'feature.quality_advanced')) THEN RAISE EXCEPTION 'AUDIT_CATALOG_WRITE_DENIED' USING ERRCODE='42501';END IF;
 $insert$);EXECUTE body;
 SELECT pg_get_functiondef('p6one_delivery.audit_assessment(uuid)'::regprocedure) INTO body;
 IF position('(act.source_entity_type=''audit'' AND act.source_entity_id=a.id)' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_SCORE_ANCHOR_MISSING';END IF;
 body:=replace(body,'(act.source_entity_type=''audit'' AND act.source_entity_id=a.id)', '(act.source_entity_type=''audit'' AND act.source_entity_id=a.id) OR (a.template_id=''QUALITY_TARGET_P6ONE'' AND act.priority=''critical'')');
 body:=replace(body,'SELECT DISTINCT nc.* FROM a JOIN public.project_audit_responses r ON r.audit_id=a.id AND r.organization_id=a.organization_id AND r.archived_at IS NULL
 JOIN public.project_nonconformities nc ON nc.id=r.nonconformity_id AND nc.organization_id=a.organization_id AND nc.project_id=a.project_id AND nc.archived_at IS NULL',
 'SELECT nc.* FROM a JOIN public.project_nonconformities nc ON nc.organization_id=a.organization_id AND nc.project_id=a.project_id AND nc.archived_at IS NULL WHERE (a.template_id=''QUALITY_TARGET_P6ONE'' AND nc.severity IN (''major'',''critical'')) OR EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=a.id AND r.organization_id=a.organization_id AND r.nonconformity_id=nc.id AND r.archived_at IS NULL)');EXECUTE body;
END $$;
CREATE TRIGGER p6_audit_question_insert_guard BEFORE INSERT ON public.project_audit_questions FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_template_guard();
CREATE TRIGGER p6_audit_theme_insert_guard BEFORE INSERT ON public.project_audit_themes FOR EACH ROW EXECUTE FUNCTION p6one_delivery.audit_template_guard();
COMMIT;
