BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
ALTER TABLE public.project_staffing_assignments ADD COLUMN function_id uuid REFERENCES public.hr_functions(id) ON DELETE RESTRICT;
ALTER TABLE public.project_staffing_assignments ALTER COLUMN planned_hours DROP DEFAULT,ALTER COLUMN allocation_percent DROP DEFAULT;
CREATE FUNCTION public.p6one_hr_assignment_role() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.function_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_functions WHERE id=NEW.function_id AND organization_id=NEW.organization_id AND is_active) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ASSIGNMENT_ROLE_DENIED'; END IF;
 IF NEW.planned_hours IS NULL OR NEW.planned_hours<0 OR NEW.allocation_percent IS NULL OR NEW.allocation_percent<0 THEN RAISE EXCEPTION 'RH_ASSIGNMENT_EXPLICIT_LOAD_REQUIRED'; END IF;
 IF TG_OP='INSERT' THEN NEW.proposed_by_employee_id:=public.current_hr_employee_id(NEW.organization_id); END IF;
 IF NEW.assignment_status IN('confirmed','active') AND (TG_OP='INSERT' OR NEW.assignment_status IS DISTINCT FROM OLD.assignment_status) THEN
  NEW.approved_by_employee_id:=public.current_hr_employee_id(NEW.organization_id);NEW.approved_at:=clock_timestamp();
 ELSIF TG_OP='UPDATE' THEN
  NEW.approved_by_employee_id:=OLD.approved_by_employee_id;NEW.approved_at:=OLD.approved_at;
 ELSE NEW.approved_by_employee_id:=NULL;NEW.approved_at:=NULL;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_assignment_role() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_assignment_role BEFORE INSERT OR UPDATE ON public.project_staffing_assignments FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_assignment_role();
NOTIFY pgrst,'reload schema';
COMMIT;
