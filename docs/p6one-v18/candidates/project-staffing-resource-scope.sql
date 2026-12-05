-- Activate the existing bounded project-resource contract on DEMO.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='3s';
DO $baseline$
BEGIN
 IF to_regprocedure('public.p6_project_resource_scope(uuid,uuid)') IS NOT NULL
 OR to_regprocedure('public.p6_project_resource_scope(uuid,uuid,boolean)') IS NOT NULL
 OR md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_delivery.target_guard(uuid,text,uuid,text)')))
  IS DISTINCT FROM '6388ee332140cbe41934b13fd6111834'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_delivery.governance_detail(uuid,uuid)')))
  IS DISTINCT FROM '13e739c38b122ad0795a9ab1598a3641'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.p6_project_record_detail(uuid,uuid)')))
  IS DISTINCT FROM 'edbf702824834dfd4100cda2a0a507f9'
 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.hr_employees'::regclass)
 THEN RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_BASELINE_DRIFT'; END IF;
END
$baseline$;

CREATE FUNCTION p6one_staffing_private.can_manage_project_assignment(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $guard$
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
  OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR NOT EXISTS(
  SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
   AND m.role IS NOT NULL AND m.role<>'external' AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) OR NOT EXISTS(
  SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements e ON e.plan_version_id=s.plan_version_id
   WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN('trialing','active')
    AND s.starts_at<=statement_timestamp() AND (s.ends_at IS NULL OR s.ends_at>statement_timestamp())
    AND e.entitlement_key='module.projects' AND e.enabled
 ) OR public.p6one_authorize(p_tenant,'resources','READ') IS NOT TRUE
 OR public.p6one_authorize(p_tenant,'resources','WRITE') IS NOT TRUE
 OR NOT EXISTS(SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)
 THEN RETURN false; END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');
 RETURN true;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$guard$;
REVOKE ALL ON FUNCTION p6one_staffing_private.can_manage_project_assignment(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

DO $staffing_integrity$
DECLARE v_definition text;
 v_old constant text:=$previous$  IF NEW.organization_id<>'d3600000-0000-4000-8002-000000000000'::uuid OR NEW.project_id<>'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid OR NOT EXISTS(SELECT FROM p6one_admin.demo360_hr_unlinked_commands k WHERE k.organization_id=NEW.organization_id AND k.employee_id=NEW.employee_id AND k.request_id='e20a30fd-6d29-4ee1-9365-3fe9d02f6aac'::uuid) THEN$previous$;
 v_new constant text:=$next$  IF NOT p6one_staffing_private.can_manage_project_assignment(NEW.organization_id,NEW.project_id) AND (NEW.organization_id<>'d3600000-0000-4000-8002-000000000000'::uuid OR NEW.project_id<>'0678dde3-ffd2-4134-b06c-e4d64391151d'::uuid OR NOT EXISTS(SELECT FROM p6one_admin.demo360_hr_unlinked_commands k WHERE k.organization_id=NEW.organization_id AND k.employee_id=NEW.employee_id AND k.request_id='e20a30fd-6d29-4ee1-9365-3fe9d02f6aac'::uuid)) THEN$next$;
BEGIN
 SELECT pg_get_functiondef(oid) INTO v_definition FROM pg_proc WHERE oid=to_regprocedure('p6one_staffing_private.assert_assignment_resource()')
  AND md5(prosrc)='83e73d8aa54d9ac9dbcbb8eb68037ba7';
 IF v_definition IS NULL OR (length(v_definition)-length(replace(v_definition,v_old,'')))/length(v_old)<>1
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_RESOURCE_TRIGGER_DRIFT'; END IF;
 EXECUTE replace(v_definition,v_old,v_new);
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('p6one_staffing_private.assert_assignment_resource()') AND md5(prosrc)='069640c6d24a63a2292f0708e133b818')
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_RESOURCE_TRIGGER_RESULT_DRIFT'; END IF;
END
$staffing_integrity$;

CREATE FUNCTION public.p6_project_resource_scope(p_tenant uuid,p_project uuid,p_for_assignment boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $scope$
DECLARE
 v_snapshot jsonb;
 v_people jsonb;
 v_options jsonb;
 v_assignment_rows jsonb;
 v_role text;
BEGIN
 SELECT m.role INTO v_role FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
  AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
  AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_role IS NULL OR p_project IS NULL OR NOT EXISTS(
  SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements e ON e.plan_version_id=s.plan_version_id
   WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN('trialing','active')
    AND s.starts_at<=statement_timestamp() AND (s.ends_at IS NULL OR s.ends_at>statement_timestamp())
    AND e.entitlement_key='module.projects' AND e.enabled
 )
 THEN RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 SELECT jsonb_build_object('project',jsonb_build_object('id',p.id,'code',p.code),
  'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,
    'startDate',t.start_date,'dueDate',t.due_date,'plannedHours',t.planned_hours,'responsibleId',t.assignee_employee_id)
    ORDER BY t.id)
   FROM public.project_tasks t
   WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL),'[]'::jsonb))
 INTO v_snapshot FROM public.project_projects p
 WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL;
 IF v_snapshot IS NULL THEN
  RETURN jsonb_build_object('currentSnapshot',NULL,'people','[]'::jsonb);
 END IF;

 -- Keep the exact existing linked-person projection for all consumers.
 v_people:=public.p6_project_record_detail(p_tenant,p_project)->'people';
 IF jsonb_typeof(v_people) IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_UNAVAILABLE'; END IF;
 IF p_for_assignment IS NOT TRUE THEN
  RETURN jsonb_build_object('currentSnapshot',v_snapshot,'people',v_people);
 END IF;
 IF NOT p6one_staffing_private.can_manage_project_assignment(p_tenant,p_project) THEN
  RETURN jsonb_build_object('currentSnapshot',v_snapshot,'people',v_people,'assignmentAuthority',false);
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name))
   ORDER BY e.last_name,e.first_name,e.id),'[]'::jsonb)
 INTO v_options FROM public.hr_employees e
 WHERE e.organization_id=p_tenant AND e.is_active
  AND e.employment_status IN ('preboarding','probation','active','notice_period');
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',a.id,'task_id',a.task_id,'employee_id',a.employee_id,'staffing_need_id',a.staffing_need_id,
   'assignment_status',a.assignment_status,'start_date',a.start_date,'end_date',a.end_date,
   'planned_hours',a.planned_hours,'allocation_percent',a.allocation_percent,'assignment_reason',a.assignment_reason,
   'updated_at',a.updated_at) ORDER BY a.start_date,a.id),'[]'::jsonb)
 INTO v_assignment_rows FROM public.project_staffing_assignments a
 WHERE a.organization_id=p_tenant AND a.project_id=p_project;
 RETURN jsonb_build_object('currentSnapshot',v_snapshot,'people',v_people,'assignablePeople',v_options,'assignmentRows',v_assignment_rows,'assignmentAuthority',true,
  'canConfirmAssignment',public.p6one_authorize(p_tenant,'resources','VALIDATE') IS TRUE);
EXCEPTION WHEN insufficient_privilege THEN
 RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_DENIED' USING ERRCODE='42501';
END
$scope$;
REVOKE ALL ON FUNCTION public.p6_project_resource_scope(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_project_resource_scope(uuid,uuid,boolean) TO authenticated;
-- Preserve the existing assignment integrity and audit triggers. This entry only saves planned rows.
CREATE FUNCTION public.p6_project_staffing_assignment_write(
 p_tenant uuid,p_project uuid,p_assignment uuid,p_expected_updated_at timestamptz,
 p_task uuid,p_employee uuid,p_need uuid,p_start date,p_end date,p_hours numeric,p_allocation numeric,p_reason text,p_confirm boolean DEFAULT false
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $save$
DECLARE
 v_previous public.project_staffing_assignments%ROWTYPE;
 v_reason text:=btrim(p_reason);
 v_id uuid;
 v_hours numeric:=round(p_hours,2);
 v_allocation numeric:=round(p_allocation,4);
BEGIN
 IF NOT p6one_staffing_private.can_manage_project_assignment(p_tenant,p_project)
 THEN RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_confirm IS NULL OR (p_confirm AND (p_expected_updated_at IS NULL
  OR public.p6one_authorize(p_tenant,'resources','VALIDATE') IS NOT TRUE))
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_VALIDATION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_assignment IS NULL OR p_task IS NULL OR p_employee IS NULL OR p_start IS NULL OR p_end IS NULL
  OR p_start>p_end OR p_end-p_start>3660 OR (v_hours>0 AND v_hours<=100000) IS NOT TRUE
  OR (v_allocation>0 AND v_allocation<=2) IS NOT TRUE OR length(v_reason) IS NULL OR length(v_reason) NOT BETWEEN 1 AND 2000
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_INPUT_INVALID' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT FROM public.project_tasks t WHERE t.id=p_task AND t.organization_id=p_tenant AND t.project_id=p_project
  AND t.archived_at IS NULL AND t.start_date<=p_start AND t.due_date>=p_end)
 OR NOT EXISTS(SELECT FROM public.hr_employees e WHERE e.id=p_employee AND e.organization_id=p_tenant AND e.is_active
  AND e.employment_status IN ('preboarding','probation','active','notice_period'))
 OR (p_need IS NOT NULL AND NOT EXISTS(SELECT FROM public.project_staffing_needs n
    WHERE n.id=p_need AND n.organization_id=p_tenant AND n.project_id=p_project))
 THEN RAISE EXCEPTION 'PROJECT_STAFFING_REFERENCE_DENIED' USING ERRCODE='42501'; END IF;

 v_id:=CASE WHEN p_expected_updated_at IS NOT NULL THEN p_assignment ELSE
  left(encode(sha256(convert_to('project-staffing-assignment:'||p_tenant::text||':'||p_project::text||':'||p_assignment::text,'UTF8')),'hex'),32)::uuid END;
 PERFORM pg_advisory_xact_lock(hashtextextended('project-staffing-assignment:'||v_id::text,0));
 SELECT * INTO v_previous FROM public.project_staffing_assignments a
 WHERE a.id=v_id AND a.organization_id=p_tenant AND a.project_id=p_project FOR UPDATE;
 IF FOUND THEN
  IF p_confirm THEN
   IF v_previous.assignment_status<>'planned' OR v_previous.updated_at IS DISTINCT FROM p_expected_updated_at
    OR ROW(v_previous.task_id,v_previous.employee_id,v_previous.staffing_need_id,v_previous.start_date,v_previous.end_date,
     v_previous.planned_hours,v_previous.allocation_percent,v_previous.assignment_reason)
     IS DISTINCT FROM ROW(p_task,p_employee,p_need,p_start,p_end,v_hours,v_allocation,v_reason)
   THEN RAISE EXCEPTION 'PROJECT_STAFFING_CONFLICT' USING ERRCODE='22023'; END IF;
   UPDATE public.project_staffing_assignments SET assignment_status='confirmed'
   WHERE id=v_id AND organization_id=p_tenant AND project_id=p_project;
  ELSIF p_expected_updated_at IS NULL THEN
   IF ROW(v_previous.task_id,v_previous.employee_id,v_previous.staffing_need_id,v_previous.start_date,v_previous.end_date,
    v_previous.planned_hours,v_previous.allocation_percent,v_previous.assignment_reason)
    IS DISTINCT FROM ROW(p_task,p_employee,p_need,p_start,p_end,v_hours,v_allocation,v_reason)
   THEN RAISE EXCEPTION 'PROJECT_STAFFING_CONFLICT' USING ERRCODE='22023'; END IF;
  ELSE
   IF v_previous.assignment_status NOT IN('draft','proposed','planned') OR v_previous.updated_at IS DISTINCT FROM p_expected_updated_at
   THEN RAISE EXCEPTION 'PROJECT_STAFFING_CONFLICT' USING ERRCODE='22023'; END IF;
   UPDATE public.project_staffing_assignments SET task_id=p_task,employee_id=p_employee,staffing_need_id=p_need,
    start_date=p_start,end_date=p_end,planned_hours=v_hours,allocation_percent=v_allocation,assignment_reason=v_reason
   WHERE id=v_id AND organization_id=p_tenant AND project_id=p_project;
  END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'PROJECT_STAFFING_CONFLICT' USING ERRCODE='22023'; END IF;
  INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,task_id,employee_id,staffing_need_id,
   start_date,end_date,planned_hours,allocation_percent,assignment_reason,assignment_status)
  VALUES(v_id,p_tenant,p_project,p_task,p_employee,p_need,p_start,p_end,v_hours,v_allocation,v_reason,'planned')
  ON CONFLICT(id) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'PROJECT_STAFFING_CONFLICT' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN jsonb_build_object('id',v_id,'organization_id',p_tenant,'project_id',p_project,'status',CASE WHEN p_confirm THEN 'confirmed' ELSE coalesce(v_previous.assignment_status,'planned') END);
END
$save$;
REVOKE ALL ON FUNCTION public.p6_project_staffing_assignment_write(uuid,uuid,uuid,timestamptz,uuid,uuid,uuid,date,date,numeric,numeric,text,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_project_staffing_assignment_write(uuid,uuid,uuid,timestamptz,uuid,uuid,uuid,date,date,numeric,numeric,text,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
