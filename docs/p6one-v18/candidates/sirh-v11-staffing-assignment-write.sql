BEGIN;
DO $precondition$
BEGIN
 IF current_setting('p6one.rh_staffing_write_target',true) IS DISTINCT FROM current_database()
  OR to_regprocedure('public.p6one_hr_staffing_assignment_write(uuid,uuid,timestamptz,jsonb)') IS NOT NULL
  OR to_regprocedure('p6one_staffing_private.can_manage_project_assignment(uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
  OR NOT EXISTS (SELECT FROM pg_class WHERE oid='public.project_staffing_assignments'::regclass AND relrowsecurity)
  OR NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.project_staffing_assignments'::regclass
    AND tgfoid=to_regprocedure('p6one_staffing_private.assert_assignment_resource()') AND tgenabled IN ('O','A'))
 THEN RAISE EXCEPTION 'SIRH_STAFFING_WRITE_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION public.p6one_hr_staffing_assignment_write(
 p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $save$
DECLARE
 v_previous public.project_staffing_assignments%ROWTYPE;
 v_saved public.project_staffing_assignments%ROWTYPE;
 v_project uuid;
 v_employee uuid;
 v_need uuid;
 v_function uuid;
 v_start date;
 v_end date;
 v_hours numeric;
 v_allocation numeric;
 v_status text;
 v_reason text;
BEGIN
 IF p_organization_id IS NULL OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR octet_length(p_values::text)>16000
   OR EXISTS(SELECT FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(ARRAY[
    'organization_id','project_id','employee_id','staffing_need_id','function_id','start_date','end_date',
    'planned_hours','allocation_percent','assignment_status','assignment_reason'
   ]))
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_VALUES_INVALID' USING ERRCODE='22023'; END IF;

 v_project:=(p_values->>'project_id')::uuid;
 IF (p_values->>'organization_id')::uuid IS DISTINCT FROM p_organization_id OR v_project IS NULL
  OR p6one_staffing_private.can_manage_project_assignment(p_organization_id,v_project) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_DENIED' USING ERRCODE='42501'; END IF;

 v_employee:=(p_values->>'employee_id')::uuid;
 v_need:=(p_values->>'staffing_need_id')::uuid;
 v_function:=(p_values->>'function_id')::uuid;
 v_start:=(p_values->>'start_date')::date;
 v_end:=(p_values->>'end_date')::date;
 v_hours:=(p_values->>'planned_hours')::numeric;
 v_allocation:=(p_values->>'allocation_percent')::numeric;
 v_status:=p_values->>'assignment_status';
 v_reason:=nullif(btrim(p_values->>'assignment_reason'),'');
 IF v_employee IS NULL OR v_function IS NULL OR v_start IS NULL OR v_end IS NULL
  OR NOT isfinite(v_start) OR NOT isfinite(v_end) OR v_end<v_start OR v_end-v_start>3660
  OR (v_hours>=0 AND v_hours<=100000) IS NOT TRUE OR (v_allocation>=0 AND v_allocation<=2) IS NOT TRUE
  OR v_reason IS NULL OR length(v_reason)>2000 OR v_status IS NULL
  OR v_status NOT IN ('proposed','planned','confirmed','active','completed','cancelled')
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_VALUES_INVALID' USING ERRCODE='22023'; END IF;
 IF (v_status IN ('confirmed','active') OR v_allocation>1)
  AND public.p6one_authorize(p_organization_id,'resources','VALIDATE') IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_STAFFING_VALIDATION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT FROM public.hr_employees e WHERE e.organization_id=p_organization_id AND e.id=v_employee)
  OR NOT EXISTS(SELECT FROM public.hr_functions f WHERE f.organization_id=p_organization_id AND f.id=v_function AND f.is_active)
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_REFERENCE_DENIED' USING ERRCODE='42501'; END IF;
 IF v_need IS NOT NULL AND NOT EXISTS(
  SELECT FROM public.project_staffing_needs n WHERE n.organization_id=p_organization_id AND n.project_id=v_project AND n.id=v_need
 )
 THEN RAISE EXCEPTION 'RH_NEED_REFERENCE_DENIED' USING ERRCODE='42501'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('project-staffing-assignment:'||p_id::text,0));
 SELECT * INTO v_previous FROM public.project_staffing_assignments a
 WHERE a.id=p_id AND a.organization_id=p_organization_id AND a.project_id=v_project
 FOR UPDATE;

 IF FOUND THEN
  IF v_previous.employee_id IS DISTINCT FROM v_employee
  THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_DENIED' USING ERRCODE='42501'; END IF;
  IF p_expected_updated_at IS NULL THEN
   IF ROW(v_previous.staffing_need_id,v_previous.function_id,v_previous.start_date,v_previous.end_date,
     v_previous.planned_hours,v_previous.allocation_percent,v_previous.assignment_status,v_previous.assignment_reason)
    IS DISTINCT FROM ROW(v_need,v_function,v_start,v_end,v_hours,v_allocation,v_status,v_reason)
   THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_CONFLICT' USING ERRCODE='40001'; END IF;
   v_saved:=v_previous;
  ELSE
   IF v_previous.updated_at IS DISTINCT FROM p_expected_updated_at
   THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_CONFLICT' USING ERRCODE='40001'; END IF;
   IF v_previous.task_id IS NOT NULL AND NOT EXISTS(
    SELECT FROM public.project_tasks t WHERE t.id=v_previous.task_id AND t.organization_id=p_organization_id
      AND t.project_id=v_project AND t.archived_at IS NULL AND t.start_date<=v_start AND t.due_date>=v_end
   )
   THEN RAISE EXCEPTION 'RH_ASSIGNMENT_TASK_PERIOD_DENIED' USING ERRCODE='22023'; END IF;
   UPDATE public.project_staffing_assignments SET staffing_need_id=v_need,function_id=v_function,
    start_date=v_start,end_date=v_end,planned_hours=v_hours,allocation_percent=v_allocation,
    assignment_status=v_status,assignment_reason=v_reason
   WHERE id=p_id AND organization_id=p_organization_id AND project_id=v_project
   RETURNING * INTO STRICT v_saved;
  END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL
  THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_DENIED' USING ERRCODE='42501'; END IF;
  INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,staffing_need_id,function_id,
   start_date,end_date,planned_hours,allocation_percent,assignment_status,assignment_reason)
  VALUES(p_id,p_organization_id,v_project,v_employee,v_need,v_function,v_start,v_end,v_hours,v_allocation,v_status,v_reason)
  ON CONFLICT(id) DO NOTHING RETURNING * INTO v_saved;
  IF NOT FOUND THEN RAISE EXCEPTION 'RH_ASSIGNMENT_WRITE_DENIED' USING ERRCODE='42501'; END IF;
 END IF;

 RETURN jsonb_build_object('id',v_saved.id,'organization_id',v_saved.organization_id,'project_id',v_saved.project_id,
  'employee_id',v_saved.employee_id,'staffing_need_id',v_saved.staffing_need_id,'function_id',v_saved.function_id,
  'start_date',v_saved.start_date,'end_date',v_saved.end_date,'planned_hours',v_saved.planned_hours,
  'allocation_percent',v_saved.allocation_percent,'assignment_status',v_saved.assignment_status,
  'assignment_reason',v_saved.assignment_reason,'updated_at',v_saved.updated_at);
END
$save$;
REVOKE ALL ON FUNCTION public.p6one_hr_staffing_assignment_write(uuid,uuid,timestamptz,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_staffing_assignment_write(uuid,uuid,timestamptz,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
