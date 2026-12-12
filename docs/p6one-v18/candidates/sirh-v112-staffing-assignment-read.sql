BEGIN;
DO $precondition$
BEGIN
 IF to_regprocedure('public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date)') IS NOT NULL
 OR to_regprocedure('p6one_staffing_private.can_manage_project_assignment(uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR NOT EXISTS (
   SELECT FROM pg_class WHERE oid='public.project_staffing_assignments'::regclass AND relrowsecurity
 ) THEN RAISE EXCEPTION 'SIRH_STAFFING_READ_PRECONDITION'; END IF;
END
$precondition$;

-- The base table has broad column privileges and its existing RLS is unchanged.
-- Keep economic fields and the internal decision trace outside the projection.
CREATE FUNCTION public.p6one_hr_staffing_assignment_read(
 p_organization_id uuid,
 p_project_id uuid DEFAULT NULL,
 p_employee_id uuid DEFAULT NULL,
 p_need_id uuid DEFAULT NULL,
 p_assignment_id uuid DEFAULT NULL,
 p_from date DEFAULT NULL,
 p_to date DEFAULT NULL
) RETURNS TABLE(
 id uuid,organization_id uuid,project_id uuid,employee_id uuid,staffing_need_id uuid,
 task_id uuid,function_id uuid,assignment_status text,start_date date,end_date date,
 planned_hours numeric,allocation_percent numeric,assignment_reason text,updated_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $read$
DECLARE
 v_self uuid;
 v_all_people boolean;
BEGIN
 IF p_organization_id IS NULL OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR p6one_session_read.require_active(true) IS NULL
 OR public.is_organization_member(p_organization_id) IS NOT TRUE
 OR public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_READ_DENIED' USING ERRCODE='42501'; END IF;

 IF (p_from IS NULL)<>(p_to IS NULL)
 OR (p_from IS NOT NULL AND (
   NOT isfinite(p_from) OR NOT isfinite(p_to)
   OR p_from<DATE '1900-01-01' OR p_to>DATE '9999-12-31'
   OR p_to<p_from OR p_to>p_from+3660
 ))
 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_READ_PERIOD_INVALID' USING ERRCODE='22023'; END IF;

 v_self:=public.current_hr_employee_id(p_organization_id);
 v_all_people:=(public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin')
  AND public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL)
  AND public.p6one_authorize(p_organization_id,'resources','READ','reporting',p_organization_id)) IS TRUE;

 RETURN QUERY
 WITH matching AS MATERIALIZED (
  SELECT a.id,a.organization_id,a.project_id,a.employee_id,a.staffing_need_id,a.task_id,a.function_id,
         a.assignment_status,a.start_date,a.end_date,a.planned_hours,a.allocation_percent,a.assignment_reason,a.updated_at
  FROM public.project_staffing_assignments a
  WHERE a.organization_id=p_organization_id
   AND (p_project_id IS NULL OR a.project_id=p_project_id)
   AND (p_employee_id IS NULL OR a.employee_id=p_employee_id)
   AND (p_need_id IS NULL OR a.staffing_need_id=p_need_id)
   AND (p_assignment_id IS NULL OR a.id=p_assignment_id)
   AND (p_from IS NULL OR (a.start_date<=p_to AND a.end_date>=p_from))
 ), authorized_projects AS MATERIALIZED (
  SELECT p.id,
    CASE WHEN v_all_people THEN true
         ELSE p6one_staffing_private.can_manage_project_assignment(p_organization_id,p.id) IS TRUE
    END AS manage_people
  FROM (SELECT DISTINCT m.project_id FROM matching m) candidates
  JOIN public.project_projects p ON (p.organization_id,p.id)=(p_organization_id,candidates.project_id)
  WHERE p.archived_at IS NULL
    AND public.p6one_authorize(p_organization_id,'projects','READ','project',p.id) IS TRUE
 )
 SELECT a.id,a.organization_id,a.project_id,a.employee_id,a.staffing_need_id,a.task_id,a.function_id,
   a.assignment_status::text,a.start_date,a.end_date,a.planned_hours::numeric,a.allocation_percent::numeric,
   a.assignment_reason::text,a.updated_at
 FROM matching a
 JOIN authorized_projects p ON p.id=a.project_id
 JOIN public.hr_employees e ON (e.organization_id,e.id)=(a.organization_id,a.employee_id)
 WHERE p.manage_people OR e.id=v_self OR e.manager_employee_id=v_self;
END
$read$;
REVOKE ALL ON FUNCTION public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
