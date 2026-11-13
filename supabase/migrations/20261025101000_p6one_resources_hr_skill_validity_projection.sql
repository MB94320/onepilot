BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Existing canonical projection, same columns and security_invoker boundary.
-- A dated certification must cover the requested staffing period. NULL expiry
-- is an unspecified expiry, never an invented legal validity duration.
CREATE OR REPLACE VIEW public.project_staffing_skill_match_overview WITH(security_invoker=true,security_barrier=true) AS
 SELECT n.organization_id,n.id AS staffing_need_id,n.project_id,n.title AS staffing_need_title,n.start_date,n.end_date,n.requested_hours,
 e.id AS employee_id,e.full_name,e.employee_number,e.job_name,e.function_name,e.department_name,
 count(ns.id) AS required_skill_count,
 count(es.id) FILTER(WHERE coalesce(es.current_level,es.level)>=ns.required_level) AS matched_skill_count,
 CASE WHEN count(ns.id)=0 OR count(ns.id) FILTER(WHERE es.id IS NULL)>0 THEN NULL::numeric
 ELSE round(count(es.id) FILTER(WHERE coalesce(es.current_level,es.level)>=ns.required_level)::numeric/count(ns.id),4) END AS skill_match_rate,
 max(e.loaded_daily_cost) AS loaded_daily_cost,max(e.loaded_hourly_cost) AS loaded_hourly_cost,
 count(ns.id) FILTER(WHERE es.id IS NULL) AS unknown_skill_count
 FROM public.project_staffing_needs n
 JOIN public.hr_employee_overview e ON e.organization_id=n.organization_id AND e.is_active AND e.employment_status IN('preboarding','probation','active','notice_period')
 LEFT JOIN public.project_staffing_need_skills ns ON ns.organization_id=n.organization_id AND ns.staffing_need_id=n.id
 LEFT JOIN public.hr_employee_skills es ON es.organization_id=n.organization_id AND es.employee_id=e.id AND es.canonical_skill_id=ns.canonical_skill_id
  AND es.canonical_skill_id IS NOT NULL AND es.validation_status IN('manager_validated','hr_validated') AND es.validated_at IS NOT NULL AND es.validated_by_employee_id IS NOT NULL AND es.archived_at IS NULL AND es.status='active'
  AND (es.valid_until IS NULL OR es.valid_until>=greatest(CURRENT_DATE,n.end_date))
 WHERE n.staffing_status IN('open','partially_staffed')
 GROUP BY n.organization_id,n.id,n.project_id,n.title,n.start_date,n.end_date,n.requested_hours,e.id,e.full_name,e.employee_number,e.job_name,e.function_name,e.department_name;
NOTIFY pgrst,'reload schema';
COMMIT;
