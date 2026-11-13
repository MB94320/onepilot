BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Legacy project_id points at public.projects, NOT the delivery project master.
-- Never reinterpret it or backfill by name/number.
ALTER TABLE public.hr_time_activity_entries ADD COLUMN canonical_project_id uuid REFERENCES public.project_projects(id);
ALTER TABLE public.hr_time_activity_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hr_time_activity_entries FROM PUBLIC,anon;
CREATE POLICY rh_time_read_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,'resources','READ'));
CREATE POLICY rh_time_insert_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
CREATE POLICY rh_time_update_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,'resources','WRITE')) WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
CREATE POLICY rh_time_delete_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR DELETE TO authenticated USING(public.p6one_authorize(organization_id,'resources','WRITE'));

CREATE FUNCTION public.p6one_hr_canonical_time_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE actor uuid:=auth.uid(); subject_org uuid; amount numeric; day_total numeric;
BEGIN
 subject_org:=CASE WHEN TG_OP='DELETE' THEN OLD.organization_id ELSE NEW.organization_id END;
 IF actor IS NULL THEN
  IF coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb ? 'role' OR current_user<>'postgres' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_AUTH_REQUIRED'; END IF;
 ELSIF NOT public.p6one_authorize(subject_org,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_WRITE_DENIED'; END IF;
 IF TG_OP='DELETE' THEN
  IF OLD.validation_manager_status='approved' THEN RAISE EXCEPTION 'RH_APPROVED_TIME_IMMUTABLE'; END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id OR NEW.employee_id IS DISTINCT FROM OLD.employee_id OR NEW.created_by IS DISTINCT FROM OLD.created_by) THEN RAISE EXCEPTION 'RH_TIME_IDENTITY_IMMUTABLE'; END IF;
 IF NEW.employee_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_RESOURCE_DENIED'; END IF;
 IF NEW.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_LEGACY_PROJECT_DENIED'; END IF;
 IF NEW.canonical_project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=NEW.canonical_project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_PROJECT_DENIED'; END IF;
 IF NEW.project_id IS NOT NULL AND NEW.canonical_project_id IS NOT NULL THEN RAISE EXCEPTION 'RH_TIME_PROJECT_MASTER_AMBIGUOUS'; END IF;
 IF NEW.validation_manager_status NOT IN('draft','submitted','approved','rejected') OR NEW.validation_manager_status IS NULL THEN RAISE EXCEPTION 'RH_TIME_STATE_INVALID'; END IF;
 IF TG_OP='UPDATE' AND OLD.validation_manager_status='approved' AND (to_jsonb(NEW)-ARRAY['updated_at','updated_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['updated_at','updated_by']) THEN RAISE EXCEPTION 'RH_APPROVED_TIME_IMMUTABLE'; END IF;
 IF NEW.activity_date IS NULL OR NEW.total_hours IS NULL OR NEW.total_hours<0 OR NEW.total_hours>24 THEN RAISE EXCEPTION 'RH_TIME_HOURS_REQUIRED'; END IF;
 FOREACH amount IN ARRAY ARRAY[NEW.avv_hours,NEW.management_hours,NEW.production_hours,NEW.rework_hours,NEW.training_hours,NEW.intercontract_hours] LOOP
  IF amount IS NULL OR amount<0 OR amount>24 THEN RAISE EXCEPTION 'RH_TIME_CATEGORY_HOURS_INVALID'; END IF;
 END LOOP;
 IF NEW.total_hours<>NEW.avv_hours+NEW.management_hours+NEW.production_hours+NEW.rework_hours+NEW.training_hours+NEW.intercontract_hours THEN RAISE EXCEPTION 'RH_TIME_TOTAL_INCONSISTENT'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||NEW.employee_id::text||NEW.activity_date::text,0));
 SELECT coalesce(sum(total_hours),0) INTO day_total FROM public.hr_time_activity_entries WHERE organization_id=NEW.organization_id AND employee_id=NEW.employee_id AND activity_date=NEW.activity_date AND id<>NEW.id AND archived_at IS NULL AND status<>'rejected';
 IF day_total+NEW.total_hours>24 THEN RAISE EXCEPTION 'RH_TIME_DAILY_TOTAL_EXCEEDED'; END IF;
 IF NEW.validation_manager_status='approved' AND (TG_OP='INSERT' OR OLD.validation_manager_status IS DISTINCT FROM 'approved') THEN
  IF NEW.activity_date>current_date THEN RAISE EXCEPTION 'RH_TIME_FUTURE_ACTUAL_DENIED'; END IF;
  IF actor IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') OR EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND user_id=actor) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_INDEPENDENT_VALIDATION_REQUIRED'; END IF;
  NEW.manager_validated_at:=clock_timestamp(); NEW.manager_validated_by:=actor; NEW.status:='approved';
 ELSIF NEW.validation_manager_status='rejected' AND (TG_OP='INSERT' OR OLD.validation_manager_status IS DISTINCT FROM 'rejected') THEN
  IF actor IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') OR nullif(btrim(NEW.manager_rejection_reason),'') IS NULL OR EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.employee_id AND user_id=actor) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_REJECTION_AUTHORITY_REQUIRED'; END IF;
  NEW.manager_rejected_at:=clock_timestamp(); NEW.manager_validated_at:=NULL; NEW.manager_validated_by:=NULL; NEW.status:='rejected';
 ELSIF NEW.validation_manager_status<>'approved' THEN
  NEW.manager_validated_at:=NULL; NEW.manager_validated_by:=NULL;
  IF NEW.status IN('approved','manager_approved') THEN RAISE EXCEPTION 'RH_TIME_APPROVAL_STATE_INCONSISTENT'; END IF;
 END IF;
 NEW.duration_hours:=NEW.total_hours;
 NEW.time_entry_status:=NEW.status;
 IF TG_OP='INSERT' THEN NEW.created_by:=actor; NEW.created_at:=clock_timestamp(); END IF;
 NEW.updated_by:=actor; NEW.updated_at:=clock_timestamp();
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_canonical_time_boundary() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_canonical_time_boundary BEFORE INSERT OR UPDATE OR DELETE ON public.hr_time_activity_entries FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_canonical_time_boundary();

-- Same immutable server audit ledger, no client-generated audit and no secret.
CREATE FUNCTION public.p6one_hr_time_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item public.hr_time_activity_entries;
BEGIN
 item:=CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES(item.organization_id,item.employee_id,'time_activity',item.id,lower(TG_OP),CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_time'));
 RETURN NULL;
END $$;
ALTER FUNCTION public.p6one_hr_time_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_time_audit() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER rh_canonical_time_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_time_activity_entries FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_time_audit();

-- A week/detail save is one transaction. Existing RLS and boundary trigger stay
-- authoritative. Exact allowlist, bound JSON, CAS, no arbitrary table or SQL.
CREATE FUNCTION public.p6one_hr_save_time_entries(p_organization_id uuid,p_entries jsonb) RETURNS uuid[] LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE command jsonb; body jsonb; row_id uuid; expected timestamptz; current_version timestamptz; fields text; selectors text; affected integer; result uuid[]:=ARRAY[]::uuid[];
 allowed constant text[]:=ARRAY['activity_date','activity_type','canonical_project_id','employee_id','project_number','project_designation','project_status','project_start_date','project_end_date','avv_hours','management_hours','production_hours','rework_hours','training_hours','intercontract_hours','loaded_hourly_rate','avv_cost','management_cost','production_cost','rework_cost','training_cost','intercontract_cost','purchase_cost','expense_cost','total_hours','total_cost','week_number','month_number','month_label','comments','description','status','validation_manager_status','submitted_at','archived_at'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_WRITE_DENIED'; END IF;
 IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' OR jsonb_array_length(p_entries) NOT BETWEEN 1 AND 62 THEN RAISE EXCEPTION 'RH_TIME_BATCH_INVALID'; END IF;
 -- Deterministic lock ordering prevents duplicate-submit races and deadlocks.
 FOR command IN SELECT value FROM jsonb_array_elements(p_entries) ORDER BY value->>'id' LOOP
  row_id:=(command->>'id')::uuid; body:=command->'values'; expected:=(command->>'expected_updated_at')::timestamptz;
  IF row_id IS NULL OR row_id=ANY(result) OR jsonb_typeof(body) IS DISTINCT FROM 'object' OR body='{}'::jsonb OR EXISTS(SELECT 1 FROM jsonb_object_keys(body) k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'RH_TIME_BATCH_FIELDS_INVALID'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||row_id::text,0));
  SELECT updated_at INTO current_version FROM public.hr_time_activity_entries WHERE id=row_id AND organization_id=p_organization_id FOR UPDATE;
  IF FOUND THEN
   IF expected IS NULL OR current_version IS DISTINCT FROM expected THEN RAISE EXCEPTION 'RH_TIME_CONCURRENT_UPDATE'; END IF;
   SELECT string_agg(format('%I=(jsonb_populate_record(NULL::public.hr_time_activity_entries,$1)).%I',k,k),',') INTO fields FROM jsonb_object_keys(body) k;
   EXECUTE format('UPDATE public.hr_time_activity_entries SET %s WHERE id=$2 AND organization_id=$3',fields) USING body,row_id,p_organization_id;
  ELSE
   IF expected IS NOT NULL THEN RAISE EXCEPTION 'RH_TIME_CONCURRENT_UPDATE'; END IF;
   body:=body||jsonb_build_object('id',row_id,'organization_id',p_organization_id,'created_by',auth.uid());
   SELECT string_agg(format('%I',k),','),string_agg(format('(jsonb_populate_record(NULL::public.hr_time_activity_entries,$1)).%I',k),',') INTO fields,selectors FROM jsonb_object_keys(body) k;
   EXECUTE format('INSERT INTO public.hr_time_activity_entries(%s) SELECT %s',fields,selectors) USING body;
  END IF;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TIME_SAVE_NOT_ALLOWED'; END IF;
  result:=array_append(result,row_id);
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_time_entries(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_time_entries(uuid,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
