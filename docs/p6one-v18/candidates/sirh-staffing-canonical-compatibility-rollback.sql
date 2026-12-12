BEGIN;
DO $rollback$
BEGIN
 IF md5(pg_get_viewdef('public.project_staffing_skill_match_overview'::regclass,true)) <> '62788ec273bae0638174934550491426' THEN
   RAISE EXCEPTION 'RH_STAFFING_SKILL_PROJECTION_ROLLBACK_CHANGED';
 END IF;
END
$rollback$;
-- Keep the optional column to avoid invalidating PostgREST and consumers which
-- already requested it. NULL keeps canonical compatibility unverified.
CREATE OR REPLACE VIEW public.project_staffing_skill_match_overview
WITH (security_invoker=true, security_barrier=false) AS
 SELECT n.organization_id,
    n.id AS staffing_need_id,
    n.project_id,
    n.title AS staffing_need_title,
    n.start_date,
    n.end_date,
    n.requested_hours,
    e.id AS employee_id,
    e.full_name,
    e.employee_number,
    e.job_name,
    e.function_name,
    e.department_name,
    count(ns.skill_id) AS required_skill_count,
    count(es.skill_id) FILTER (WHERE es.level >= ns.required_level) AS matched_skill_count,
        CASE
            WHEN count(ns.skill_id) = 0 THEN 1::numeric
            ELSE round(count(es.skill_id) FILTER (WHERE es.level >= ns.required_level)::numeric / NULLIF(count(ns.skill_id), 0)::numeric, 4)
        END AS skill_match_rate,
    max(e.loaded_daily_cost) AS loaded_daily_cost,
    max(e.loaded_hourly_cost) AS loaded_hourly_cost,
    NULL::bigint AS unknown_skill_count
   FROM project_staffing_needs n
     JOIN hr_employee_overview e ON e.organization_id = n.organization_id AND e.is_active = true
     LEFT JOIN project_staffing_need_skills ns ON ns.staffing_need_id = n.id
     LEFT JOIN hr_employee_skills es ON es.employee_id = e.id AND es.skill_id = ns.skill_id AND (es.validation_status = ANY (ARRAY['manager_validated'::text, 'hr_validated'::text]))
  WHERE n.staffing_status = ANY (ARRAY['open'::text, 'partially_staffed'::text])
  GROUP BY n.organization_id, n.id, n.project_id, n.title, n.start_date, n.end_date, n.requested_hours, e.id, e.full_name, e.employee_number, e.job_name, e.function_name, e.department_name;
NOTIFY pgrst,'reload schema';
COMMIT;
