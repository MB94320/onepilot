-- Additive Audit RH corrective actions, in the existing QMS register.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
 IF (
   SELECT count(*) FROM pg_catalog.pg_class WHERE oid IN (
     'public.project_actions'::regclass, 'public.project_audit_events'::regclass
   ) AND relrowsecurity
 ) <> 2 OR NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.project_actions'::regclass
     AND tgname='p6_quality_project_action_source' AND tgenabled IN ('O','A')
 ) OR NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='public.project_actions'::regclass
     AND attname='project_id' AND NOT attnotnull
 ) THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_QMS_PRECONDITION'; END IF;
 PERFORM 'p6one_delivery.require_hr_audit_access(uuid,boolean)'::regprocedure;
 PERFORM 'public.next_project_code(uuid,integer,text)'::regprocedure;
END
$preflight$;

CREATE FUNCTION public.p6one_hr_audit_action_access(p_tenant uuid, p_write boolean)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
BEGIN
 PERFORM p6one_delivery.require_hr_audit_access(p_tenant,p_write);
 RETURN public.p6_feature_authorized(p_tenant,'quality.capa','READ') IS TRUE
   AND (NOT p_write OR public.p6_feature_authorized(p_tenant,'quality.capa','WRITE') IS TRUE);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_access(uuid,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_access(uuid,boolean) TO authenticated;

-- The canonical register exposes the HR rows only under the exact HR and QMS authority.
CREATE POLICY project_actions_hr_audit_select ON public.project_actions AS RESTRICTIVE FOR SELECT TO authenticated
 USING (project_id IS NOT NULL OR origin_type IS DISTINCT FROM 'audit' OR source_entity_type IS DISTINCT FROM 'audit_response'
   OR public.p6one_hr_audit_action_access(organization_id,false));
CREATE POLICY project_actions_hr_audit_insert ON public.project_actions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (project_id IS NOT NULL OR origin_type IS DISTINCT FROM 'audit' OR source_entity_type IS DISTINCT FROM 'audit_response');
CREATE POLICY project_actions_hr_audit_update ON public.project_actions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (project_id IS NOT NULL OR origin_type IS DISTINCT FROM 'audit' OR source_entity_type IS DISTINCT FROM 'audit_response'
   OR public.p6one_hr_audit_action_access(organization_id,true))
 WITH CHECK (project_id IS NOT NULL OR origin_type IS DISTINCT FROM 'audit' OR source_entity_type IS DISTINCT FROM 'audit_response'
   OR public.p6one_hr_audit_action_access(organization_id,true));
CREATE POLICY project_actions_hr_audit_delete ON public.project_actions AS RESTRICTIVE FOR DELETE TO authenticated
 USING (project_id IS NOT NULL OR origin_type IS DISTINCT FROM 'audit' OR source_entity_type IS DISTINCT FROM 'audit_response');

CREATE POLICY project_audit_events_hr_action_read ON public.project_audit_events AS RESTRICTIVE FOR SELECT TO authenticated
 USING (entity_table <> 'project_actions' OR project_id IS NOT NULL
   OR coalesce(after_data->>'origin_type',before_data->>'origin_type') IS DISTINCT FROM 'audit'
   OR coalesce(after_data->>'source_entity_type',before_data->>'source_entity_type') IS DISTINCT FROM 'audit_response'
   OR public.p6one_hr_audit_action_access(organization_id,false));

-- Invoked by the QMS source trigger. It reveals no row or source detail.
CREATE FUNCTION public.p6one_hr_audit_action_source_allowed(p_tenant uuid,p_audit uuid,p_question uuid,p_create boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
 SELECT public.p6one_hr_audit_action_access(p_tenant,true) AND EXISTS (
  SELECT 1 FROM public.project_audits a JOIN public.project_audit_responses r
    ON r.audit_id=a.id AND r.organization_id=a.organization_id AND r.project_id IS NULL AND r.archived_at IS NULL
  WHERE a.id=p_audit AND a.organization_id=p_tenant AND a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT'
    AND a.archived_at IS NULL AND a.status NOT IN ('completed','cancelled') AND a.workflow_stage NOT IN ('validated','closed')
    AND r.question_id=p_question
    AND (NOT p_create OR r.answer IN ('no','partial') AND nullif(btrim(r.finding),'') IS NOT NULL)
 );
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_source_allowed(uuid,uuid,uuid,boolean)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_source_allowed(uuid,uuid,uuid,boolean) TO authenticated;

DO $guards$
DECLARE
 definition text := pg_get_functiondef('p6one_delivery.action_project_source_guard()'::regprocedure);
 source_anchor constant text := '  IF NEW.project_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.project_audits';
 response_anchor constant text := '  IF source_type=''audit_response'' AND NOT EXISTS(SELECT 1 FROM public.project_audit_responses';
 assessment_anchor constant text := 'act.project_id=a.project_id AND act.archived_at IS NULL';
BEGIN
 IF cardinality(string_to_array(definition,source_anchor))<>2
   OR cardinality(string_to_array(definition,response_anchor))<>2
   OR position('AUDIT_OPEN_ACTION_ARCHIVE_DENIED' IN definition)=0 THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_SOURCE_BASELINE_CHANGED';
 END IF;
 definition := replace(definition,source_anchor,$fragment$
  IF NEW.project_id IS NULL THEN
   IF source_type <> 'audit_response' OR NEW.origin_type IS DISTINCT FROM 'audit'
      OR NEW.source_entity_type IS DISTINCT FROM 'audit_response'
      OR NEW.action_category IS DISTINCT FROM 'corrective'
      OR public.p6one_hr_audit_action_source_allowed(NEW.organization_id,NEW.origin_id,NEW.source_entity_id,TG_OP='INSERT') IS NOT TRUE THEN
    RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';
   END IF;
  ELSIF NOT EXISTS(SELECT 1 FROM public.project_audits$fragment$);
 definition := replace(definition,response_anchor,
   '  IF NEW.project_id IS NOT NULL AND source_type=''audit_response'' AND NOT EXISTS(SELECT 1 FROM public.project_audit_responses');
 EXECUTE definition;

 definition := pg_get_functiondef('p6one_delivery.audit_assessment(uuid)'::regprocedure);
 IF cardinality(string_to_array(definition,assessment_anchor))<>2 THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_ASSESSMENT_BASELINE_CHANGED';
 END IF;
 EXECUTE replace(definition,assessment_anchor,
   'act.project_id IS NOT DISTINCT FROM a.project_id AND act.archived_at IS NULL');
END
$guards$;

CREATE FUNCTION public.p6one_hr_audit_actions_read(p_tenant uuid, p_audit uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
 audit public.project_audits;
 rows jsonb;
BEGIN
 IF public.p6one_hr_audit_action_access(p_tenant,false) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT * INTO audit FROM public.project_audits a WHERE a.id=p_audit AND a.organization_id=p_tenant
   AND a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',a.id,'questionId',a.source_entity_id,'number',a.code,'title',a.title,
   'dueDate',a.due_date,'status',a.status,'owner',a.owner_name,'expected',a.expected_result,
   'effective',a.effectiveness_status='effective'
 ) ORDER BY a.created_at,a.id),'[]'::jsonb) INTO rows
 FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id IS NULL
   AND a.origin_type='audit' AND a.origin_id=audit.id AND a.source_entity_type='audit_response' AND a.archived_at IS NULL;
 RETURN jsonb_build_object('auditId',audit.id,'actions',rows,'assessment',audit.assessment,
   'canCreate',audit.workflow_stage NOT IN ('validated','closed') AND audit.status NOT IN ('completed','cancelled')
     AND public.p6one_hr_audit_action_access(p_tenant,true)
     AND has_function_privilege('authenticated','public.p6one_hr_audit_action_create(uuid,uuid,uuid,integer,uuid,text,date,text)','execute'));
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_actions_read(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_actions_read(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_action_create(
 p_tenant uuid,p_audit uuid,p_question uuid,p_revision integer,p_action uuid,p_title text,p_due date,p_expected text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
 audit public.project_audits;
 response public.project_audit_responses;
 existing public.project_actions;
 title_value text := nullif(btrim(p_title),'');
 expected_value text := nullif(btrim(p_expected),'');
 ref text;
BEGIN
 IF public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_question IS NULL OR p_revision IS NULL OR p_revision NOT BETWEEN 1 AND 999999999
   OR p_action IS NULL OR title_value IS NULL OR length(title_value)>200
   OR p_due IS NULL OR NOT isfinite(p_due)
   OR expected_value IS NULL OR length(expected_value)>2000 THEN
  RAISE EXCEPTION 'HR_AUDIT_ACTION_INVALID' USING ERRCODE='22023';
 END IF;

 SELECT * INTO audit FROM public.project_audits a WHERE a.id=p_audit AND a.organization_id=p_tenant
   AND a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT' AND a.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_SOURCE_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('hr-audit-action:'||p_action::text,0));
 SELECT * INTO existing FROM public.project_actions a WHERE a.id=p_action
   AND a.organization_id=p_tenant AND a.project_id IS NULL AND a.origin_type='audit'
   AND a.origin_id=audit.id AND a.source_entity_type='audit_response' AND a.source_entity_id=p_question
   AND a.archived_at IS NULL;
 IF FOUND THEN
  IF (existing.title,existing.due_date,existing.expected_result) IS DISTINCT FROM (title_value,p_due,expected_value) THEN
   RAISE EXCEPTION 'HR_AUDIT_ACTION_CONFLICT' USING ERRCODE='23505';
  END IF;
  RETURN public.p6one_hr_audit_actions_read(p_tenant,p_audit);
 END IF;

 SELECT * INTO response FROM public.project_audit_responses r WHERE r.audit_id=audit.id AND r.organization_id=p_tenant
  AND r.project_id IS NULL AND r.question_id=p_question AND r.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_SOURCE_DENIED' USING ERRCODE='42501'; END IF;
 IF response.revision<>p_revision THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_STALE' USING ERRCODE='40001'; END IF;

 SELECT q->>'code' INTO ref FROM jsonb_array_elements(audit.template_snapshot->'questions') q
 WHERE q->>'id'=p_question::text;
 IF ref IS NULL THEN RAISE EXCEPTION 'HR_AUDIT_ACTION_SOURCE_DENIED' USING ERRCODE='42501'; END IF;

 INSERT INTO public.project_actions(
   id,organization_id,project_id,code,title,action_type,action_category,origin_type,origin_id,origin_reference,
   source_entity_type,source_entity_id,source_reference,due_date,expected_result,priority,status,progress_percent
 ) VALUES(
   p_action,p_tenant,NULL,public.next_project_code(p_tenant,extract(year FROM current_date)::integer,'ACT'),
   title_value,'corrective','corrective','audit',audit.id,audit.audit_number,
   'audit_response',p_question,ref,p_due,expected_value,'normal','todo',0
 );
 RETURN public.p6one_hr_audit_actions_read(p_tenant,p_audit);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_create(uuid,uuid,uuid,integer,uuid,text,date,text)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_create(uuid,uuid,uuid,integer,uuid,text,date,text) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
