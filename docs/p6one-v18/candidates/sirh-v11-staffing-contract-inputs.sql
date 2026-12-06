BEGIN;
DO $precondition$
BEGIN
 IF current_setting('p6one.rh_capacity_target',true) IS DISTINCT FROM current_database() THEN
  RAISE EXCEPTION 'RH_CAPACITY_EXPLICIT_TARGET_REQUIRED';
 END IF;
 IF to_regprocedure('public.current_organization_role(uuid)') IS NULL
  OR to_regprocedure('public.current_hr_employee_id(uuid)') IS NULL
  OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
  OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL THEN
  RAISE EXCEPTION 'RH_CAPACITY_AUTHORITY_REQUIRED';
 END IF;
END
$precondition$;

CREATE FUNCTION p6one_project_capacity_private.staffing_pattern_input(p_pattern jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $pattern$
 WITH weekdays(day) AS (VALUES ('monday'),('tuesday'),('wednesday'),('thursday'),('friday'),('saturday'),('sunday')),
 values_by_day AS (
  SELECT w.day,
   p_pattern->'days'->w.day->>'morningHours' AS morning,
   p_pattern->'days'->w.day->>'afternoonHours' AS afternoon,
   p_pattern->'fullTimeReference'->'dailyHours'->>w.day AS nominal
  FROM weekdays w
 )
 SELECT CASE WHEN jsonb_typeof(p_pattern) IS DISTINCT FROM 'object' THEN NULL
 ELSE
  CASE WHEN jsonb_typeof(p_pattern->'days')='object' THEN jsonb_build_object('days',
   coalesce((SELECT jsonb_object_agg(day,jsonb_build_object(
    'morningHours',CASE WHEN morning ~ '^[0-9]{1,2}([.][0-9]{1,6})?$' THEN morning::numeric END,
    'afternoonHours',CASE WHEN afternoon ~ '^[0-9]{1,2}([.][0-9]{1,6})?$' THEN afternoon::numeric END
   )) FROM values_by_day WHERE (p_pattern->'days') ? day),'{}'::jsonb))
  ELSE '{}'::jsonb END
  ||
  CASE WHEN p_pattern ? 'fullTimeReference' THEN jsonb_build_object('fullTimeReference',
   CASE WHEN p_pattern->'fullTimeReference'='null'::jsonb THEN NULL
   ELSE jsonb_build_object(
    'sourceScheduleId',CASE WHEN p_pattern->'fullTimeReference'->>'sourceScheduleId'
       ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      THEN p_pattern->'fullTimeReference'->>'sourceScheduleId' END,
    'dailyHours',coalesce((SELECT jsonb_object_agg(day,CASE
     WHEN nominal ~ '^[0-9]{1,2}([.][0-9]{1,6})?$' THEN nominal::numeric END)
    FROM values_by_day),'{}'::jsonb)
   ) END)
  ELSE '{}'::jsonb END
 END
$pattern$;
REVOKE ALL ON FUNCTION p6one_project_capacity_private.staffing_pattern_input(jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_hr_staffing_contract_inputs(
 p_organization_id uuid,p_employee_ids uuid[],p_from date,p_to date
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $capacity$
DECLARE
 v_role text;
 v_self uuid;
 v_all boolean;
 v_count integer;
 v_contracts jsonb;
 v_schedules jsonb;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR p6one_session_read.require_active(true) IS NULL
    OR public.p6one_authorize(p_organization_id,'resources','READ',NULL,NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_CAPACITY_INPUTS_DENIED' USING ERRCODE='42501'; END IF;

 IF p_organization_id IS NULL OR p_employee_ids IS NULL OR array_ndims(p_employee_ids) IS DISTINCT FROM 1
    OR cardinality(p_employee_ids) NOT BETWEEN 1 AND 200
    OR cardinality(p_employee_ids)<>(SELECT count(DISTINCT employee_id) FROM unnest(p_employee_ids) AS ids(employee_id))
    OR p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to)
    OR p_from<DATE '1900-01-01' OR p_to>DATE '9999-12-31' OR p_to<p_from OR p_to-p_from>3660
 THEN RAISE EXCEPTION 'RH_CAPACITY_INPUTS_INVALID' USING ERRCODE='22023'; END IF;

 v_role:=public.current_organization_role(p_organization_id);
 v_all:=v_role='tenant_owner' OR (
  v_role='tenant_admin'
  AND public.p6one_authorize(p_organization_id,'resources','ADMIN',NULL,NULL) IS TRUE
  AND public.p6one_authorize(p_organization_id,'resources','READ','reporting',p_organization_id) IS TRUE
 );
 v_self:=CASE WHEN v_all IS TRUE THEN NULL ELSE public.current_hr_employee_id(p_organization_id) END;
 IF (SELECT count(*) FROM public.hr_employees e
  WHERE e.organization_id=p_organization_id AND e.id=ANY(p_employee_ids) AND (
   v_all IS TRUE
   OR (v_role IN ('tenant_admin','manager','member') AND e.id=v_self)
   OR (v_role='manager' AND e.manager_employee_id=v_self)
  ))<>cardinality(p_employee_ids)
 THEN RAISE EXCEPTION 'RH_CAPACITY_INPUTS_DENIED' USING ERRCODE='42501'; END IF;

 WITH c AS MATERIALIZED (
  SELECT x.id,x.employee_id,x.status,x.is_primary,x.start_date,x.end_date,x.work_schedule_id,
   x.working_time_type,x.activity_rate,x.weekly_pattern,x.weekly_work_pattern
  FROM public.hr_employee_contracts x
  WHERE x.organization_id=p_organization_id AND x.employee_id=ANY(p_employee_ids)
    AND x.status IN ('active','signed','current','confirmed')
    AND x.start_date<=p_to AND (x.end_date IS NULL OR x.end_date>=p_from)
  ORDER BY x.employee_id,x.start_date,x.id LIMIT 1001
 )
 SELECT count(*),coalesce(jsonb_agg(jsonb_build_object(
  'employee_id',c.employee_id,'status',c.status,'is_primary',c.is_primary,'start_date',c.start_date,'end_date',c.end_date,
  'work_schedule_id',c.work_schedule_id,'working_time_type',c.working_time_type,'activity_rate',c.activity_rate,
  'weekly_pattern',p6one_project_capacity_private.staffing_pattern_input(c.weekly_pattern),
  'weekly_work_pattern',p6one_project_capacity_private.staffing_pattern_input(c.weekly_work_pattern)
 ) ORDER BY c.employee_id,c.start_date,c.id),'[]'::jsonb),(
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'monday_hours',s.monday_hours,'tuesday_hours',s.tuesday_hours,
   'wednesday_hours',s.wednesday_hours,'thursday_hours',s.thursday_hours,'friday_hours',s.friday_hours,
   'saturday_hours',s.saturday_hours,'sunday_hours',s.sunday_hours) ORDER BY s.id),'[]'::jsonb)
  FROM public.hr_work_schedules s
  WHERE s.organization_id=p_organization_id AND s.id IN (SELECT c.work_schedule_id FROM c)
 ) INTO v_count,v_contracts,v_schedules FROM c;
 IF v_count>1000 THEN RAISE EXCEPTION 'RH_CAPACITY_INPUTS_LIMIT' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('organizationId',p_organization_id,'from',p_from,'to',p_to,
  'employeeIds',to_jsonb(p_employee_ids),'contracts',v_contracts,'schedules',v_schedules);
END
$capacity$;
REVOKE ALL ON FUNCTION public.p6one_hr_staffing_contract_inputs(uuid,uuid[],date,date)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_staffing_contract_inputs(uuid,uuid[],date,date) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
