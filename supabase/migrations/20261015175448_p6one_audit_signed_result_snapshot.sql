-- Local additive business fix. Existing authorizations, owners, ACLs and RLS stay unchanged.
BEGIN;
SET LOCAL ROLE postgres;
ALTER TABLE public.project_audits ADD COLUMN result_snapshot jsonb;
COMMENT ON COLUMN public.project_audits.result_snapshot IS 'Server-captured inputs and assessment at validation. NULL means no historical capture; never backfilled from current data.';
DO $migration$
DECLARE body text;
BEGIN
 SELECT pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure) INTO body;
 IF position(' IF TG_OP=''UPDATE'' THEN' IN body)=0 OR position(' result:=p6one_delivery.audit_assessment(NEW.id);state:=result->>''state'';' IN body)=0 OR position(' RETURN NEW;' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_RESULT_GUARD_ANCHOR_MISSING';END IF;
 body:=replace(body,' IF TG_OP=''UPDATE'' THEN',$guard$
 IF TG_OP='INSERT' THEN NEW.result_snapshot:=NULL;
 ELSIF NEW.result_snapshot IS DISTINCT FROM OLD.result_snapshot THEN RAISE EXCEPTION 'AUDIT_RESULT_IMMUTABLE';END IF;
 IF TG_OP='UPDATE' THEN$guard$);
 body:=replace(body,' result:=p6one_delivery.audit_assessment(NEW.id);state:=result->>''state'';',$guard$
 IF TG_OP='UPDATE' AND OLD.workflow_stage IN ('validated','closed') THEN result:=OLD.assessment;NEW.previous_score:=OLD.previous_score;
 ELSE result:=p6one_delivery.audit_assessment(NEW.id);END IF;
 state:=result->>'state';$guard$);
 -- Preserve the signed result, but never bypass the current closure gate.
 IF position('IF NOT coalesce((result->>''closureAllowed'')::boolean,false) THEN' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_RESULT_CLOSURE_ANCHOR_MISSING';END IF;
 body:=replace(body,'IF NOT coalesce((result->>''closureAllowed'')::boolean,false) THEN',
 'IF NOT coalesce((result->>''closureAllowed'')::boolean,false) OR (NEW.workflow_stage=''closed'' AND NOT coalesce((p6one_delivery.audit_assessment(NEW.id)->>''closureAllowed'')::boolean,false)) THEN');
 body:=replace(body,' RETURN NEW;',$guard$
 IF NEW.workflow_stage='validated' AND (TG_OP='INSERT' OR OLD.workflow_stage IS DISTINCT FROM 'validated') THEN
  NEW.result_snapshot:=jsonb_build_object('version',1,'engine','P6ONE_AUDIT_ASSESSMENT_V1',
   'capturedAt',NEW.validated_at,'capturedBy',NEW.validated_by,'assessment',NEW.assessment,
   -- Calculation inputs only: no names, narratives, evidence, source provenance or HR data.
   'responses',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'audit_id',r.audit_id,'question_id',r.question_id,'theme_id',r.theme_id,'answer',r.answer,'reevaluation_required',r.reevaluation_required,'nonconformity_id',r.nonconformity_id,'revision',r.revision) ORDER BY r.question_id) FROM public.project_audit_responses r WHERE r.audit_id=NEW.id AND r.organization_id=NEW.organization_id AND r.project_id=NEW.project_id AND r.archived_at IS NULL),'[]'),
   'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'project_id',a.project_id,'origin_id',a.origin_id,'origin_type',a.origin_type,'source_entity_id',a.source_entity_id,'source_entity_type',a.source_entity_type,'status',a.status,'closure_validated',a.closure_validated,'priority',a.priority,'action_category',a.action_category,'effectiveness_status',a.effectiveness_status,'effectiveness_review_date',a.effectiveness_review_date,'actual_result',nullif(btrim(a.actual_result),'') IS NOT NULL,'due_date',a.due_date,'replanned_due_date',a.replanned_due_date) ORDER BY a.id) FROM public.project_actions a WHERE a.organization_id=NEW.organization_id AND a.project_id=NEW.project_id AND a.archived_at IS NULL),'[]'),
   'nonconformities',coalesce((SELECT jsonb_agg(jsonb_build_object('id',n.id,'project_id',n.project_id,'severity',n.severity,'status',n.status) ORDER BY n.id) FROM public.project_nonconformities n WHERE n.organization_id=NEW.organization_id AND n.project_id=NEW.project_id AND n.archived_at IS NULL),'[]'));
 END IF;
 RETURN NEW;$guard$);
 EXECUTE body;
 SELECT pg_get_functiondef('public.refresh_project_audit_score(uuid)'::regprocedure) INTO body;
 IF position('WHERE id=target_audit_id;' IN body)=0 THEN RAISE EXCEPTION 'AUDIT_RESULT_REFRESH_ANCHOR_MISSING';END IF;
 body:=replace(body,'UPDATE public.project_audits SET updated_at=clock_timestamp() WHERE id=target_audit_id;',
 'UPDATE public.project_audits SET updated_at=clock_timestamp() WHERE id=target_audit_id AND workflow_stage NOT IN (''validated'',''closed'');');
 EXECUTE body;
END $migration$;
NOTIFY pgrst, 'reload schema';
COMMIT;
