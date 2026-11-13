BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
CREATE FUNCTION public.p6one_hr_staffing_link_integrity() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE need_id uuid;
BEGIN
 IF TG_TABLE_NAME='project_staffing_needs' THEN need_id:=NEW.id;ELSE need_id:=NEW.staffing_need_id;END IF;
 IF need_id IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||need_id::text,0));END IF;
 IF TG_TABLE_NAME='project_staffing_needs' THEN
  IF TG_OP='UPDATE' AND NEW.project_id IS DISTINCT FROM OLD.project_id THEN RAISE EXCEPTION 'RH_NEED_PROJECT_IMMUTABLE'; END IF;
  IF EXISTS(SELECT 1 FROM public.project_staffing_assignments a WHERE a.organization_id=NEW.organization_id AND a.staffing_need_id=NEW.id AND a.assignment_status IN('proposed','planned','confirmed','active') AND (a.start_date<NEW.start_date OR a.end_date>NEW.end_date)) THEN RAISE EXCEPTION 'RH_NEED_PERIOD_EXCLUDES_ASSIGNMENT'; END IF;
 ELSE
  IF NEW.staffing_need_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_staffing_needs n WHERE n.id=NEW.staffing_need_id AND n.organization_id=NEW.organization_id AND n.project_id=NEW.project_id AND n.start_date<=NEW.start_date AND n.end_date>=NEW.end_date AND (NEW.assignment_status NOT IN('proposed','planned','confirmed','active') OR n.staffing_status IN('open','partially_staffed','staffed'))) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ASSIGNMENT_NEED_PERIOD_DENIED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_staffing_link_integrity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_need_link_integrity BEFORE INSERT OR UPDATE ON public.project_staffing_needs FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_staffing_link_integrity();
CREATE TRIGGER rh_assignment_link_integrity BEFORE INSERT OR UPDATE ON public.project_staffing_assignments FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_staffing_link_integrity();
NOTIFY pgrst,'reload schema';
COMMIT;
