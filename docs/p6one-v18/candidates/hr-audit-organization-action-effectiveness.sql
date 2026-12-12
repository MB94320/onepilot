-- Canonical QMS effectiveness for corrective actions of organization-level HR audits only.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';

DO $preflight$
BEGIN
 IF to_regnamespace('p6one_hr_audit_action_owner_private') IS NULL
 OR to_regprocedure('p6one_delivery.quality_capa_review_guard()') IS NOT NULL
 OR position('canCreate' IN pg_get_functiondef('public.p6one_hr_audit_actions_read(uuid,uuid)'::regprocedure))=0
 OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.project_actions'::regclass
   AND tgname='audit_pmo_project_actions' AND tgenabled IN ('O','A'))
 THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_PRECONDITION'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_delivery.quality_capa_review_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
AS $fn$
DECLARE
  actor uuid := auth.uid();
  implementation_actor uuid;
  corrective boolean;
  previous_corrective boolean := false;
  review boolean;
  closing boolean;
BEGIN
  corrective := coalesce(nullif(btrim(NEW.source_entity_type),''),btrim(NEW.origin_type),'') IN ('nonconformity','audit_response')
    AND coalesce(nullif(btrim(NEW.action_category),''),btrim(NEW.action_type),'') IN ('corrective','recurrence_prevention');
  IF TG_OP='UPDATE' THEN
    previous_corrective := coalesce(nullif(btrim(OLD.source_entity_type),''),btrim(OLD.origin_type),'') IN ('nonconformity','audit_response')
      AND coalesce(nullif(btrim(OLD.action_category),''),btrim(OLD.action_type),'') IN ('corrective','recurrence_prevention');
    IF previous_corrective AND (NEW.source_entity_type,NEW.source_entity_id,NEW.origin_type,NEW.origin_id)
      IS DISTINCT FROM (OLD.source_entity_type,OLD.source_entity_id,OLD.origin_type,OLD.origin_id)
    THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_IMMUTABLE' USING ERRCODE='42501'; END IF;
    IF previous_corrective AND OLD.status IN ('done','completed','closed') AND NOT corrective
    THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_IMMUTABLE' USING ERRCODE='42501'; END IF;
  END IF;
  IF NOT corrective THEN RETURN NEW; END IF;

  IF actor IS NULL THEN RAISE EXCEPTION 'QUALITY_ANONYMOUS_DENIED' USING ERRCODE='42501'; END IF;
  review := coalesce(NEW.effectiveness_status IN ('effective','ineffective'),false)
    AND (TG_OP='INSERT' OR NEW.effectiveness_status IS DISTINCT FROM OLD.effectiveness_status);
  closing := NEW.status='closed' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'closed');

  IF NEW.status IN ('done','completed','closed')
    AND coalesce(nullif(btrim(NEW.proof_reference),''),nullif(btrim(NEW.evidence_url),'')) IS NULL
  THEN RAISE EXCEPTION 'QUALITY_ACTION_PROOF_REQUIRED' USING ERRCODE='22023'; END IF;

  IF TG_OP='UPDATE' AND OLD.status IN ('done','completed','closed') AND NEW.status IN ('done','completed','closed')
    AND (NEW.proof_reference,NEW.evidence_url,NEW.actual_result,NEW.actual_completion_date)
      IS DISTINCT FROM (OLD.proof_reference,OLD.evidence_url,OLD.actual_result,OLD.actual_completion_date)
  THEN RAISE EXCEPTION 'QUALITY_IMPLEMENTATION_REQUIRED' USING ERRCODE='22023'; END IF;

  IF review OR closing THEN
    IF NOT public.p6one_authorize(NEW.organization_id,'quality','APPROVE')
    THEN RAISE EXCEPTION 'QUALITY_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
    IF TG_OP='INSERT' OR OLD.status NOT IN ('done','completed') OR NOT previous_corrective
    THEN RAISE EXCEPTION 'QUALITY_IMPLEMENTATION_REQUIRED' USING ERRCODE='22023'; END IF;
    IF NEW.effectiveness_review_date IS NULL OR NEW.effectiveness_review_date > CURRENT_DATE
      OR (NEW.actual_completion_date IS NOT NULL AND NEW.effectiveness_review_date < NEW.actual_completion_date)
      OR nullif(btrim(NEW.actual_result),'') IS NULL
      OR (closing AND NEW.effectiveness_status IS DISTINCT FROM 'effective')
    THEN RAISE EXCEPTION 'QUALITY_EFFECTIVENESS_REQUIRED' USING ERRCODE='22023'; END IF;
    SELECT event.actor_user_id INTO implementation_actor FROM public.project_audit_events event
     WHERE event.organization_id=OLD.organization_id AND event.project_id IS NOT DISTINCT FROM OLD.project_id
       AND event.entity_table='project_actions' AND event.entity_id=OLD.id
       AND event.after_data->>'status' IN ('done','completed')
       AND (event.before_data IS NULL OR event.before_data->>'status' NOT IN ('done','completed','closed'))
     ORDER BY event.created_at DESC,event.id DESC LIMIT 1;
    IF implementation_actor IS NULL THEN RAISE EXCEPTION 'QUALITY_IMPLEMENTATION_AUDIT_UNAVAILABLE' USING ERRCODE='55000'; END IF;
    IF implementation_actor=actor THEN RAISE EXCEPTION 'QUALITY_INDEPENDENT_REVIEW_DENIED' USING ERRCODE='42501'; END IF;
  END IF;

  IF closing THEN
    NEW.closure_validated := true;
    NEW.closure_validated_by := actor;
    NEW.closure_validated_at := statement_timestamp();
    NEW.closed_at := CURRENT_DATE;
  ELSIF TG_OP='UPDATE' AND NEW.status='closed' THEN
    IF (NEW.effectiveness_status,NEW.effectiveness_review_date,NEW.effectiveness_comment)
      IS DISTINCT FROM (OLD.effectiveness_status,OLD.effectiveness_review_date,OLD.effectiveness_comment)
    THEN RAISE EXCEPTION 'QUALITY_IMPLEMENTATION_REQUIRED' USING ERRCODE='22023'; END IF;
    NEW.closure_validated := OLD.closure_validated;
    NEW.closure_validated_by := OLD.closure_validated_by;
    NEW.closure_validated_at := OLD.closure_validated_at;
    NEW.closed_at := OLD.closed_at;
  ELSE
    IF TG_OP='UPDATE' AND OLD.status='closed' AND NOT public.p6one_authorize(NEW.organization_id,'quality','APPROVE')
    THEN RAISE EXCEPTION 'QUALITY_REOPEN_APPROVE_DENIED' USING ERRCODE='42501'; END IF;
    NEW.closure_validated := false;
    NEW.closure_validated_by := NULL;
    NEW.closure_validated_at := NULL;
    NEW.closed_at := NULL;
    IF TG_OP='UPDATE' AND OLD.status IN ('done','completed','closed') AND NEW.status NOT IN ('done','completed','closed') THEN
      NEW.effectiveness_status := 'pending';
      NEW.effectiveness_review_date := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

REVOKE ALL ON FUNCTION p6one_delivery.quality_capa_review_guard() FROM PUBLIC;
CREATE TRIGGER p6_quality_z_capa_review_hr
 BEFORE INSERT OR UPDATE ON public.project_actions FOR EACH ROW
 WHEN (NEW.project_id IS NULL AND NEW.origin_type='audit'
  AND NEW.source_entity_type='audit_response' AND NEW.action_category='corrective')
 EXECUTE FUNCTION p6one_delivery.quality_capa_review_guard();

CREATE FUNCTION p6one_hr_audit_action_owner_private.can_review(
 p_action public.project_actions
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $function$
 SELECT p_action.status IN ('done','completed')
  AND p_action.actual_completion_date IS NOT NULL
  AND nullif(btrim(p_action.actual_result),'') IS NOT NULL
  AND (nullif(btrim(p_action.proof_reference),'') IS NOT NULL OR nullif(btrim(p_action.evidence_url),'') IS NOT NULL)
  AND p_action.effectiveness_status IS DISTINCT FROM 'effective'
  AND (
   SELECT e.actor_user_id FROM public.project_audit_events e
   WHERE e.organization_id=p_action.organization_id AND e.project_id IS NULL
    AND e.entity_table='project_actions' AND e.entity_id=p_action.id
    AND e.after_data->>'status' IN ('done','completed')
    AND (e.before_data IS NULL OR e.before_data->>'status' NOT IN ('done','completed','closed'))
   ORDER BY e.created_at DESC,e.id DESC LIMIT 1
  ) <> auth.uid()
$function$;
REVOKE ALL ON FUNCTION p6one_hr_audit_action_owner_private.can_review(public.project_actions)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_hr_audit_action_owner_private.effectiveness(
 p_tenant uuid,p_audit uuid,p_action uuid,p_revision timestamptz,p_reviewed_on date,p_decision text,p_comment text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $function$
DECLARE
 action_row public.project_actions;
BEGIN
 IF public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'quality','APPROVE','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action IS NULL OR (p_revision IS NULL AND (p_reviewed_on,p_decision,p_comment) IS DISTINCT FROM (NULL::date,NULL::text,NULL::text))
 OR (p_revision IS NOT NULL AND (NOT isfinite(p_revision) OR p_decision IS NULL OR p_decision NOT IN ('effective','ineffective')
  OR p_reviewed_on IS NULL OR NOT isfinite(p_reviewed_on) OR p_reviewed_on>CURRENT_DATE OR length(coalesce(p_comment,''))>2000))
 THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_INVALID' USING ERRCODE='22023'; END IF;

 IF p_revision IS NOT NULL THEN
  PERFORM 1 FROM public.project_audits WHERE id=p_audit AND organization_id=p_tenant
   AND project_id IS NULL AND template_id='P6ONE_HR_AUDIT' AND archived_at IS NULL
   AND status NOT IN ('completed','cancelled') AND workflow_stage NOT IN ('validated','closed') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.project_actions WHERE id=p_action AND organization_id=p_tenant AND origin_id=p_audit
   AND project_id IS NULL AND origin_type='audit' AND source_entity_type='audit_response'
   AND action_category='corrective' AND archived_at IS NULL FOR UPDATE;
 END IF;

 SELECT * INTO action_row FROM public.project_actions WHERE id=p_action AND organization_id=p_tenant
  AND project_id IS NULL AND origin_id=p_audit AND origin_type='audit'
  AND source_entity_type='audit_response' AND action_category='corrective' AND archived_at IS NULL;
 IF NOT FOUND OR public.p6one_hr_audit_action_source_allowed(p_tenant,p_audit,action_row.source_entity_id,false) IS NOT TRUE
 THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_revision IS NOT NULL THEN
  IF action_row.updated_at IS DISTINCT FROM p_revision THEN
   RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_STALE' USING ERRCODE='40001';
  END IF;
  IF p_decision IS NOT DISTINCT FROM action_row.effectiveness_status THEN
   RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_ALREADY_RECORDED' USING ERRCODE='40001';
  END IF;
  IF p6one_hr_audit_action_owner_private.can_review(action_row) IS NOT TRUE THEN
   RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_INDEPENDENCE_OR_STATE' USING ERRCODE='42501';
  END IF;
  UPDATE public.project_actions
   SET status=CASE WHEN p_decision='effective' THEN 'closed' ELSE action_row.status END,
     effectiveness_status=p_decision,effectiveness_review_date=p_reviewed_on,
     effectiveness_comment=nullif(btrim(p_comment),''),updated_at=clock_timestamp()
   WHERE id=action_row.id AND organization_id=p_tenant AND updated_at=p_revision RETURNING * INTO action_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_STALE' USING ERRCODE='40001'; END IF;
 END IF;

 RETURN jsonb_build_object('actionId',action_row.id,'updatedAt',action_row.updated_at,'status',action_row.status,
   'canReview',coalesce(p6one_hr_audit_action_owner_private.can_review(action_row),false),
   'completedOn',action_row.actual_completion_date,'result',action_row.actual_result,'proof',action_row.proof_reference,
   'effectiveness',action_row.effectiveness_status,'reviewedOn',action_row.effectiveness_review_date);
END
$function$;
REVOKE ALL ON FUNCTION p6one_hr_audit_action_owner_private.effectiveness(uuid,uuid,uuid,timestamptz,date,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_hr_audit_action_owner_private.effectiveness(uuid,uuid,uuid,timestamptz,date,text,text) TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_action_effectiveness(
 p_tenant uuid,p_audit uuid,p_action uuid,p_revision timestamptz DEFAULT NULL,
 p_reviewed_on date DEFAULT NULL,p_decision text DEFAULT NULL,p_comment text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $function$
 SELECT p6one_hr_audit_action_owner_private.effectiveness(p_tenant,p_audit,p_action,p_revision,p_reviewed_on,p_decision,p_comment)
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_effectiveness(uuid,uuid,uuid,timestamptz,date,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_effectiveness(uuid,uuid,uuid,timestamptz,date,text,text) TO authenticated;

DO $registry$
DECLARE definition text := pg_get_functiondef('public.p6one_hr_audit_actions_read(uuid,uuid)'::regprocedure);
 anchor constant text := '''effective'',a.effectiveness_status=''effective''';
 added constant text := ',''canReview'',CASE WHEN public.p6one_hr_audit_action_access(p_tenant,true) AND public.p6one_authorize(p_tenant,''quality'',''APPROVE'',''tenant'',NULL) THEN coalesce(p6one_hr_audit_action_owner_private.can_review(a),false) ELSE false END';
BEGIN
 IF cardinality(string_to_array(definition,anchor))<>2 THEN RAISE EXCEPTION 'HR_AUDIT_EFFECTIVENESS_REGISTRY_CHANGED'; END IF;
 EXECUTE replace(definition,anchor,anchor||added);
END
$registry$;

NOTIFY pgrst,'reload schema';
COMMIT;
