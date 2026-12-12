-- Record implementation of a single organizational Audit RH CAPA; effectiveness is independent.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';

DO $contract$
BEGIN
 IF to_regnamespace('p6one_hr_audit_action_owner_private') IS NULL
 OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.project_actions'::regclass
   AND tgname='p6_quality_project_action_source' AND tgenabled IN ('O','A'))
 OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.project_actions'::regclass
   AND tgname='audit_pmo_project_actions' AND tgenabled IN ('O','A'))
 THEN RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_PRECONDITION'; END IF;
END
$contract$;

CREATE FUNCTION p6one_hr_audit_action_owner_private.record_implementation(
 p_tenant uuid,p_audit uuid,p_action uuid,p_revision timestamptz,p_completed_on date,p_result text,p_proof text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $function$
DECLARE
 action_row public.project_actions;
 result_value text := nullif(btrim(p_result),'');
 proof_value text := nullif(btrim(p_proof),'');
BEGIN
 IF public.p6one_hr_audit_action_access(p_tenant,true) IS NOT TRUE THEN
  RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_revision IS NULL OR NOT isfinite(p_revision)
    OR p_completed_on IS NULL OR NOT isfinite(p_completed_on) OR p_completed_on>CURRENT_DATE
    OR result_value IS NULL OR length(result_value)>2000 OR proof_value IS NULL OR length(proof_value)>250
 THEN RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_INVALID' USING ERRCODE='22023'; END IF;

 PERFORM 1 FROM public.project_audits a WHERE a.id=p_audit AND a.organization_id=p_tenant
   AND a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT' AND a.archived_at IS NULL
   AND a.status NOT IN ('completed','cancelled') AND a.workflow_stage NOT IN ('validated','closed') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO action_row FROM public.project_actions a WHERE a.id=p_action
   AND a.organization_id=p_tenant AND a.project_id IS NULL AND a.origin_type='audit'
   AND a.origin_id=p_audit AND a.source_entity_type='audit_response' AND a.action_category='corrective'
   AND a.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR public.p6one_hr_audit_action_source_allowed(
   p_tenant,p_audit,action_row.source_entity_id,false) IS NOT TRUE
 THEN RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

 IF action_row.status IN ('done','completed')
    AND (action_row.actual_completion_date,action_row.actual_result,action_row.proof_reference)
      IS NOT DISTINCT FROM (p_completed_on,result_value,proof_value)
 THEN RETURN jsonb_build_object('actionId',action_row.id,'updatedAt',action_row.updated_at,'status',action_row.status); END IF;
 IF action_row.status NOT IN ('draft','open','todo','planned','active','in_progress','pending','on_hold','blocked','review')
   OR action_row.closure_validated OR action_row.owner_employee_id IS NULL
 THEN RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_IMMUTABLE' USING ERRCODE='40001'; END IF;
 IF action_row.updated_at IS DISTINCT FROM p_revision THEN
  RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_STALE' USING ERRCODE='40001';
 END IF;

 UPDATE public.project_actions a
 SET actual_completion_date=p_completed_on,actual_result=result_value,proof_reference=proof_value,
   status='done',progress_percent=100,updated_at=clock_timestamp()
 WHERE a.id=action_row.id AND a.organization_id=p_tenant AND a.updated_at=p_revision
 RETURNING a.* INTO action_row;
 IF NOT FOUND THEN RAISE EXCEPTION 'HR_AUDIT_IMPLEMENTATION_STALE' USING ERRCODE='40001'; END IF;
 RETURN jsonb_build_object('actionId',action_row.id,'updatedAt',action_row.updated_at,'status',action_row.status);
END
$function$;
REVOKE ALL ON FUNCTION p6one_hr_audit_action_owner_private.record_implementation(uuid,uuid,uuid,timestamptz,date,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_hr_audit_action_owner_private.record_implementation(uuid,uuid,uuid,timestamptz,date,text,text)
 TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_action_record_implementation(
 p_tenant uuid,p_audit uuid,p_action uuid,p_revision timestamptz,p_completed_on date,p_result text,p_proof text
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $function$
 SELECT p6one_hr_audit_action_owner_private.record_implementation(
  p_tenant,p_audit,p_action,p_revision,p_completed_on,p_result,p_proof)
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_action_record_implementation(uuid,uuid,uuid,timestamptz,date,text,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_action_record_implementation(uuid,uuid,uuid,timestamptz,date,text,text)
 TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
