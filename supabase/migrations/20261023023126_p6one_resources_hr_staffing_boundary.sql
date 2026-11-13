BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
DO $policies$ DECLARE object_name text; BEGIN
 FOREACH object_name IN ARRAY ARRAY['project_staffing_assignments','project_staffing_needs','project_staffing_need_skills','project_time_entries'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',object_name);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon',object_name);
  EXECUTE format('CREATE POLICY rh_read_boundary ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''READ''))',object_name);
  EXECUTE format('CREATE POLICY rh_insert_boundary ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',object_name);
  EXECUTE format('CREATE POLICY rh_update_boundary ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE'')) WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',object_name);
  EXECUTE format('CREATE POLICY rh_delete_boundary ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE''))',object_name);
 END LOOP;
END $policies$;

ALTER TABLE public.project_staffing_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_staffing_audit_events FORCE ROW LEVEL SECURITY;
DO $$ DECLARE item record; BEGIN FOR item IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='project_staffing_audit_events' LOOP EXECUTE format('DROP POLICY %I ON public.project_staffing_audit_events',item.policyname);END LOOP;END $$;
REVOKE ALL ON public.project_staffing_audit_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.project_staffing_audit_events TO authenticated;
CREATE POLICY rh_staffing_audit_read ON public.project_staffing_audit_events FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,'resources','READ'));
CREATE TRIGGER rh_staffing_audit_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.project_staffing_audit_events FOR EACH STATEMENT EXECUTE FUNCTION public.p6one_hr_audit_immutable();
ALTER FUNCTION public.log_project_staffing_audit_event() SET search_path=pg_catalog,public;
REVOKE ALL ON FUNCTION public.log_project_staffing_audit_event() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.p6one_hr_staffing_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item record; reference_org uuid; reference_project uuid; approval_needed boolean; peak numeric; actor_employee uuid;
BEGIN
 IF auth.uid() IS NULL THEN
  IF coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb ? 'role' OR current_user<>'postgres' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_AUTHENTICATED_WRITER_REQUIRED'; END IF;
 ELSIF NOT public.p6one_authorize(CASE WHEN TG_OP='DELETE' THEN OLD.organization_id ELSE NEW.organization_id END,'resources','WRITE') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_WRITE_DENIED';
 END IF;
 IF TG_OP='DELETE' THEN
  IF TG_TABLE_NAME='project_time_entries' AND OLD.status IN('manager_approved','hr_approved') THEN RAISE EXCEPTION 'RH_APPROVED_TIME_IMMUTABLE'; END IF;
  IF TG_TABLE_NAME='project_staffing_assignments' AND OLD.assignment_status IN('confirmed','active','completed') THEN RAISE EXCEPTION 'RH_ASSIGNMENT_END_INSTEAD_OF_DELETE'; END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' AND (NEW.organization_id<>OLD.organization_id OR NEW.id<>OLD.id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_IDENTITY_IMMUTABLE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_PROJECT_REFERENCE_DENIED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_RESOURCE_REFERENCE_DENIED'; END IF;
 IF NEW.task_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_tasks WHERE id=NEW.task_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TASK_REFERENCE_DENIED'; END IF;
 IF NEW.work_package_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_work_packages WHERE id=NEW.work_package_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_WORK_PACKAGE_REFERENCE_DENIED'; END IF;
 IF TG_TABLE_NAME='project_staffing_assignments' THEN
  IF NEW.end_date<NEW.start_date OR NEW.end_date-NEW.start_date>3660 THEN RAISE EXCEPTION 'RH_STAFFING_PERIOD_INVALID'; END IF;
  IF NEW.staffing_need_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_staffing_needs WHERE id=NEW.staffing_need_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_NEED_REFERENCE_DENIED'; END IF;
  IF NEW.assignment_status IN('proposed','planned','confirmed','active') THEN
   IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND is_active AND employment_status IN('preboarding','probation','active','notice_period') AND (arrival_date IS NULL OR arrival_date<=NEW.start_date) AND (departure_date IS NULL OR departure_date>=NEW.end_date)) THEN RAISE EXCEPTION 'RH_RESOURCE_INELIGIBLE_FOR_ASSIGNMENT'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.hr_employee_contracts WHERE employee_id=NEW.employee_id AND organization_id=NEW.organization_id AND start_date<=NEW.start_date AND (end_date IS NULL OR end_date>=NEW.end_date) AND status IN('active','signed','current','confirmed')) THEN RAISE EXCEPTION 'RH_ASSIGNMENT_OUTSIDE_CONTRACT'; END IF;
   IF nullif(btrim(NEW.assignment_reason),'') IS NULL THEN RAISE EXCEPTION 'RH_ASSIGNMENT_REASON_REQUIRED'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||NEW.employee_id::text,0));
   SELECT max(NEW.allocation_percent+coalesce((SELECT sum(a.allocation_percent) FROM public.project_staffing_assignments a WHERE a.organization_id=NEW.organization_id AND a.employee_id=NEW.employee_id AND a.id<>NEW.id AND a.assignment_status IN('planned','confirmed','active') AND d.day BETWEEN a.start_date AND a.end_date),0)) INTO peak
   FROM (SELECT NEW.start_date AS day UNION SELECT greatest(a.start_date,NEW.start_date) FROM public.project_staffing_assignments a WHERE a.organization_id=NEW.organization_id AND a.employee_id=NEW.employee_id AND a.id<>NEW.id AND a.assignment_status IN('planned','confirmed','active') AND a.start_date<=NEW.end_date AND a.end_date>=NEW.start_date) d;
   approval_needed:=peak>1 OR NEW.assignment_status IN('confirmed','active');
   IF approval_needed AND auth.uid() IS NOT NULL AND NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_VALIDATION_REQUIRED'; END IF;
  END IF;
  FOR item IN SELECT NEW.proposed_by_employee_id AS id UNION ALL SELECT NEW.approved_by_employee_id LOOP
   IF item.id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=item.id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ACTOR_REFERENCE_DENIED'; END IF;
  END LOOP;
 ELSE
  IF NEW.assignment_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_staffing_assignments WHERE id=NEW.assignment_id AND employee_id=NEW.employee_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_ASSIGNMENT_REFERENCE_DENIED'; END IF;
  IF TG_OP='UPDATE' AND OLD.status IN('manager_approved','hr_approved') AND (NEW.hours<>OLD.hours OR NEW.entry_date<>OLD.entry_date OR NEW.employee_id<>OLD.employee_id OR NEW.project_id<>OLD.project_id) THEN RAISE EXCEPTION 'RH_APPROVED_TIME_IMMUTABLE'; END IF;
  IF NEW.status IN('manager_approved','hr_approved') AND (TG_OP='INSERT' OR NEW.status IS DISTINCT FROM OLD.status) AND auth.uid() IS NOT NULL THEN
   IF NOT public.p6one_authorize(NEW.organization_id,'resources',CASE WHEN NEW.status='hr_approved' THEN 'APPROVE' ELSE 'VALIDATE' END) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_APPROVAL_DENIED'; END IF;
   IF EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND user_id=auth.uid()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_SELF_APPROVAL_DENIED'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_staffing_boundary() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_assignment_boundary BEFORE INSERT OR UPDATE OR DELETE ON public.project_staffing_assignments FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_staffing_boundary();
CREATE TRIGGER rh_time_boundary BEFORE INSERT OR UPDATE OR DELETE ON public.project_time_entries FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_staffing_boundary();
CREATE UNIQUE INDEX rh_assignment_no_duplicate ON public.project_staffing_assignments(organization_id,project_id,employee_id,coalesce(task_id,'00000000-0000-0000-0000-000000000000'::uuid),coalesce(work_package_id,'00000000-0000-0000-0000-000000000000'::uuid),coalesce(staffing_need_id,'00000000-0000-0000-0000-000000000000'::uuid),start_date,end_date) WHERE assignment_status IN('proposed','planned','confirmed','active');
NOTIFY pgrst,'reload schema';
COMMIT;
