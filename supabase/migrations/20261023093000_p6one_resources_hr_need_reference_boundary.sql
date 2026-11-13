BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Complements the existing canonical boundary, never a second staffing engine.
CREATE FUNCTION public.p6one_hr_need_references() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.task_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_tasks WHERE id=NEW.task_id AND organization_id=NEW.organization_id AND project_id=NEW.project_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_TASK_DENIED'; END IF;
 IF NEW.work_package_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_work_packages WHERE id=NEW.work_package_id AND organization_id=NEW.organization_id AND project_id=NEW.project_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_WORK_PACKAGE_DENIED'; END IF;
 IF NEW.requested_job_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_jobs WHERE id=NEW.requested_job_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_JOB_DENIED'; END IF;
 IF NEW.requested_function_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_functions WHERE id=NEW.requested_function_id AND organization_id=NEW.organization_id AND is_active) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_FUNCTION_DENIED'; END IF;
 IF NEW.requested_hours IS NULL OR NEW.requested_hours::text IN('NaN','Infinity','-Infinity') OR NEW.requested_hours<0 OR NEW.end_date-NEW.start_date>3660 THEN RAISE EXCEPTION 'RH_NEED_EXPLICIT_LOAD_REQUIRED'; END IF;
 IF TG_OP='INSERT' THEN NEW.requested_by_employee_id:=public.current_hr_employee_id(NEW.organization_id);
 ELSE NEW.requested_by_employee_id:=OLD.requested_by_employee_id; END IF;
 IF NEW.staffing_status IN('staffed','partially_staffed') AND (TG_OP='INSERT' OR NEW.staffing_status IS DISTINCT FROM OLD.staffing_status) THEN
  IF NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_APPROVAL_DENIED'; END IF;
  NEW.approved_by_employee_id:=public.current_hr_employee_id(NEW.organization_id);NEW.approved_at:=clock_timestamp();
 ELSIF TG_OP='UPDATE' THEN NEW.approved_by_employee_id:=OLD.approved_by_employee_id;NEW.approved_at:=OLD.approved_at;
 ELSE NEW.approved_by_employee_id:=NULL;NEW.approved_at:=NULL;END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_need_references() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_need_references BEFORE INSERT OR UPDATE ON public.project_staffing_needs FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_need_references();
-- Attribution cannot be rewritten by an otherwise authorized editor.
CREATE FUNCTION public.p6one_hr_assignment_attribution() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN NEW.proposed_by_employee_id:=OLD.proposed_by_employee_id; END IF;
 IF NEW.planned_hours::text IN('NaN','Infinity','-Infinity') OR NEW.allocation_percent::text IN('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'RH_ASSIGNMENT_LOAD_INVALID'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_assignment_attribution() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_assignment_attribution BEFORE INSERT OR UPDATE ON public.project_staffing_assignments FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_assignment_attribution();
NOTIFY pgrst,'reload schema';
COMMIT;
