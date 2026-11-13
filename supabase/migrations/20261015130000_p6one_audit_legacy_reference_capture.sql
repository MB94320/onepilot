BEGIN;
SET LOCAL ROLE postgres;
CREATE FUNCTION p6one_delivery.audit_legacy_reference(p_audit uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 WITH a AS(SELECT * FROM public.project_audits WHERE id=p_audit),q AS(
 SELECT q.* FROM a JOIN public.project_audit_questions q ON q.organization_id=a.organization_id
 JOIN public.project_audit_themes t ON t.id=q.theme_id AND t.organization_id=a.organization_id
 WHERE q.template_id IS NULL AND ((q.archived_at IS NULL AND t.archived_at IS NULL AND t.audit_scope=CASE WHEN a.audit_type='avv' THEN 'avv' ELSE 'delivery' END)
 OR EXISTS(SELECT 1 FROM public.project_audit_responses r WHERE r.audit_id=a.id AND r.question_id=q.id))
 ) SELECT jsonb_build_object('id','P6ONE_LEGACY_AUDIT_CAPTURE','version',1,'capturedAt',statement_timestamp(),
 'provenance','Référentiel historique capturé à la date indiquée ; la version antérieure non enregistrée ne peut pas être reconstituée.',
 'partialWeight',0.5,'conformThreshold',80,'partialThreshold',65,
 'themes',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.display_order) FROM public.project_audit_themes t WHERE t.id IN(SELECT theme_id FROM q)),'[]'),
 'questions',coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.question_order) FROM q),'[]'));
$$;
DO $$ DECLARE body text;BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 IF position('IF OLD.template_snapshot IS NULL AND NEW.template_id IS NOT NULL AND EXISTS' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_LEGACY_CAPTURE_ANCHOR_MISSING';END IF;
 body:=replace(body,'IF OLD.template_snapshot IS NULL AND NEW.template_id IS NOT NULL AND EXISTS',
  'IF OLD.template_snapshot IS NULL AND NEW.template_id IS NOT NULL AND NEW.template_id<>''P6ONE_LEGACY_AUDIT_CAPTURE'' AND EXISTS');
 body:=replace(body,' IF NEW.template_id IS NOT NULL AND (TG_OP=''INSERT'' OR OLD.template_snapshot IS NULL) THEN',$guard$
 IF NEW.template_id IS NULL AND NEW.template_snapshot IS NOT NULL AND (TG_OP='INSERT' OR OLD.template_snapshot IS NULL) THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_UNAVAILABLE';END IF;
 IF NEW.template_id='P6ONE_LEGACY_AUDIT_CAPTURE' AND (TG_OP='INSERT' OR OLD.template_snapshot IS NULL) THEN
  IF TG_OP='INSERT' OR NEW.template_version<>1 THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_UNAVAILABLE';END IF;
  NEW.template_snapshot:=p6one_delivery.audit_legacy_reference(NEW.id);
  IF jsonb_array_length(NEW.template_snapshot->'questions')=0 THEN RAISE EXCEPTION 'AUDIT_TEMPLATE_INCOMPLETE';END IF;
 END IF;
 IF NEW.template_id IS NOT NULL AND NEW.template_id<>'P6ONE_LEGACY_AUDIT_CAPTURE' AND (TG_OP='INSERT' OR OLD.template_snapshot IS NULL) THEN$guard$);
 EXECUTE body;
END $$;
COMMIT;
