BEGIN;
DO $preflight$
BEGIN
 IF md5(pg_get_viewdef('public.project_staffing_skill_match_overview'::regclass,true)) <> 'f27e0741e8ebdfb8d55a75420672aa61'
 OR NOT EXISTS (
   SELECT 1 FROM pg_class WHERE oid='public.project_staffing_skill_match_overview'::regclass
     AND reloptions @> ARRAY['security_invoker=true']
 ) THEN
   RAISE EXCEPTION 'RH_STAFFING_SKILL_PROJECTION_PRECONDITION_CHANGED';
 END IF;
END
$preflight$;

-- Resolve only canonical IDs. The legacy need can reference the same ID through
-- hr_skills, provided the tenant's catalogue owns that identity. Missing,
-- conflicting, expired or unvalidated evidence remains unknown.
CREATE OR REPLACE VIEW public.project_staffing_skill_match_overview
WITH (security_invoker=true, security_barrier=true) AS
SELECT n.organization_id,n.id AS staffing_need_id,n.project_id,n.title AS staffing_need_title,
 n.start_date,n.end_date,n.requested_hours,e.id AS employee_id,e.full_name,e.employee_number,
 e.job_name,e.function_name,e.department_name,
 count(ns.id) AS required_skill_count,
 count(ns.id) FILTER (WHERE evidence.level>=ns.required_level) AS matched_skill_count,
 CASE WHEN count(ns.id)=0 OR count(ns.id) FILTER (WHERE evidence.level IS NULL)>0
      THEN NULL::numeric
      ELSE round(count(ns.id) FILTER (WHERE evidence.level>=ns.required_level)::numeric/count(ns.id),4)
 END AS skill_match_rate,
 max(e.loaded_daily_cost) AS loaded_daily_cost,max(e.loaded_hourly_cost) AS loaded_hourly_cost,
 count(ns.id) FILTER (WHERE evidence.level IS NULL) AS unknown_skill_count
FROM public.project_staffing_needs n
JOIN public.hr_employee_overview e ON e.organization_id=n.organization_id AND e.is_active
 AND e.employment_status IN ('preboarding','probation','active','notice_period')
LEFT JOIN public.project_staffing_need_skills ns ON ns.organization_id=n.organization_id AND ns.staffing_need_id=n.id
LEFT JOIN public.hr_skill_catalog c ON c.organization_id=n.organization_id AND c.is_active AND c.archived_at IS NULL
 AND c.id=COALESCE(ns.canonical_skill_id,ns.skill_id)
LEFT JOIN LATERAL (
 SELECT CASE WHEN count(*)=1 THEN max(coalesce(s.current_level,s.level)) END AS level
 FROM public.hr_employee_skills s
 WHERE s.organization_id=n.organization_id AND s.employee_id=e.id AND s.canonical_skill_id=c.id
   AND s.validation_status IN ('manager_validated','hr_validated') AND s.validated_at IS NOT NULL
   AND s.validated_by_employee_id IS NOT NULL AND s.archived_at IS NULL AND s.status='active'
   AND (s.valid_until IS NULL OR s.valid_until>=greatest(CURRENT_DATE,n.end_date))
) evidence ON ns.id IS NOT NULL
WHERE n.staffing_status IN ('open','partially_staffed')
GROUP BY n.organization_id,n.id,n.project_id,n.title,n.start_date,n.end_date,n.requested_hours,
 e.id,e.full_name,e.employee_number,e.job_name,e.function_name,e.department_name;
NOTIFY pgrst,'reload schema';
COMMIT;
