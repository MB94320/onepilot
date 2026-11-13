BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
ALTER TABLE public.project_staffing_need_skills ALTER COLUMN skill_id DROP NOT NULL;
ALTER TABLE public.project_staffing_need_skills ADD COLUMN canonical_skill_id uuid REFERENCES public.hr_skill_catalog(id) ON DELETE RESTRICT;
ALTER TABLE public.project_staffing_need_skills ADD CONSTRAINT rh_need_skill_exact_master CHECK(num_nonnulls(skill_id,canonical_skill_id)=1);
CREATE UNIQUE INDEX rh_need_canonical_skill_unique ON public.project_staffing_need_skills(organization_id,staffing_need_id,canonical_skill_id) WHERE canonical_skill_id IS NOT NULL;
CREATE FUNCTION public.p6one_hr_need_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id) THEN RAISE EXCEPTION 'RH_NEED_IDENTITY_IMMUTABLE'; END IF;
 IF TG_TABLE_NAME='project_staffing_needs' THEN
  IF NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_PROJECT_DENIED'; END IF;
  IF NEW.end_date<NEW.start_date OR NEW.requested_hours<0 THEN RAISE EXCEPTION 'RH_NEED_PERIOD_OR_HOURS_INVALID'; END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM public.project_staffing_needs WHERE id=NEW.staffing_need_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_REFERENCE_DENIED'; END IF;
  IF NEW.canonical_skill_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog WHERE id=NEW.canonical_skill_id AND organization_id=NEW.organization_id AND is_active AND archived_at IS NULL) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_CANONICAL_SKILL_DENIED'; END IF;
  IF NEW.skill_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skills WHERE id=NEW.skill_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_LEGACY_SKILL_DENIED'; END IF;
  IF NEW.required_level NOT BETWEEN 0 AND 4 THEN RAISE EXCEPTION 'RH_NEED_LEVEL_INVALID'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_need_boundary() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_need_boundary BEFORE INSERT OR UPDATE ON public.project_staffing_needs FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_need_boundary();
CREATE TRIGGER rh_need_skill_boundary BEFORE INSERT OR UPDATE ON public.project_staffing_need_skills FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_need_boundary();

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
 WHERE n.staffing_status IN('open','partially_staffed')
 GROUP BY n.organization_id,n.id,n.project_id,n.title,n.start_date,n.end_date,n.requested_hours,e.id,e.full_name,e.employee_number,e.job_name,e.function_name,e.department_name;
REVOKE ALL ON public.project_staffing_skill_match_overview FROM PUBLIC,anon;
GRANT SELECT ON public.project_staffing_skill_match_overview TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
