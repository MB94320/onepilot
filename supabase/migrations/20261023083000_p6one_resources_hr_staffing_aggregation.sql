BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Aggregate independent masters before joining: needs x assignments must never
-- multiply a requested/assigned hour. Ended/cancelled commitments do not staff
-- an open need; absence of a demand is not an explicit zero-hour plan.
CREATE OR REPLACE VIEW public.project_staffing_project_overview WITH(security_invoker=true,security_barrier=true) AS
 WITH needs AS(
  SELECT organization_id,project_id,count(*) AS need_count,sum(requested_hours) AS hours
  FROM public.project_staffing_needs WHERE staffing_status IN('open','partially_staffed','staffed') GROUP BY organization_id,project_id
 ), assignments AS(
  SELECT organization_id,project_id,count(*) AS assignment_count,sum(planned_hours) AS hours
  FROM public.project_staffing_assignments WHERE assignment_status IN('planned','confirmed','active') GROUP BY organization_id,project_id
 )
 SELECT p.organization_id,p.id AS project_id,p.code AS project_code,p.name AS project_name,p.status AS project_status,p.priority,p.start_date,p.end_date,p.project_manager_employee_id,
 coalesce(n.need_count,0::bigint) AS staffing_need_count,coalesce(a.assignment_count,0::bigint) AS assignment_count,
 n.hours AS requested_hours,coalesce(a.hours,0::numeric) AS assigned_hours,
 CASE WHEN n.hours IS NULL THEN NULL::numeric ELSE greatest(n.hours-coalesce(a.hours,0::numeric),0::numeric) END AS remaining_to_staff_hours,
 round(coalesce(a.hours,0::numeric)/nullif(n.hours,0::numeric),4) AS staffing_coverage_rate
 FROM public.project_projects p LEFT JOIN needs n ON n.organization_id=p.organization_id AND n.project_id=p.id LEFT JOIN assignments a ON a.organization_id=p.organization_id AND a.project_id=p.id;
CREATE OR REPLACE VIEW public.project_staffing_employee_overview WITH(security_invoker=true,security_barrier=true) AS
 SELECT e.organization_id,e.id AS employee_id,e.full_name,e.employee_number,e.employment_status,e.is_active,e.site_name,e.department_name,e.job_name,e.function_name,e.manager_name,
 coalesce(sum(a.planned_hours),0::numeric) AS assigned_hours,count(DISTINCT a.project_id) AS assigned_project_count,count(DISTINCT a.id) AS assignment_count,
 coalesce(avg(a.allocation_percent),0::numeric) AS average_allocation_percent,
 max(e.loaded_hourly_cost) AS loaded_hourly_cost,max(e.loaded_daily_cost) AS loaded_daily_cost
 FROM public.hr_employee_overview e LEFT JOIN public.project_staffing_assignments a ON a.organization_id=e.organization_id AND a.employee_id=e.id AND a.assignment_status IN('planned','confirmed','active')
 GROUP BY e.organization_id,e.id,e.full_name,e.employee_number,e.employment_status,e.is_active,e.site_name,e.department_name,e.job_name,e.function_name,e.manager_name;
REVOKE ALL ON public.project_staffing_project_overview,public.project_staffing_employee_overview FROM PUBLIC,anon;
GRANT SELECT ON public.project_staffing_project_overview,public.project_staffing_employee_overview TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
