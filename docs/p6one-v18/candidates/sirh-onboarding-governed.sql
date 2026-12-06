BEGIN;
SET LOCAL lock_timeout='3s';

-- Restore only Onboarding on the hosted schema observed with closed RLS.
DO $precondition$
DECLARE v_constraint text;
BEGIN
 IF to_regprocedure('public.p6one_hr_save_onboarding(uuid,uuid,timestamptz,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
 OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.hr_onboarding_plans'::regclass AND relrowsecurity)
 OR EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='public.hr_onboarding_plans'::regclass)
 OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.hr_onboarding_plans'::regclass AND NOT tgisinternal)
 OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.hr_audit_logs'::regclass AND relrowsecurity) THEN
   RAISE EXCEPTION 'RH_ONBOARDING_INSTALL_BOUNDARY_CHANGED';
 END IF;
 SELECT pg_get_expr(conbin,conrelid) INTO STRICT v_constraint
 FROM pg_constraint WHERE conrelid='public.hr_audit_logs'::regclass AND conname='hr_audit_logs_entity_type_check' AND contype='c';
 IF position('''onboarding''' IN v_constraint)=0 THEN
   ALTER TABLE public.hr_audit_logs DROP CONSTRAINT hr_audit_logs_entity_type_check;
   EXECUTE format('ALTER TABLE public.hr_audit_logs ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK ((%s) OR entity_type=%L)',v_constraint,'onboarding');
 END IF;
END
$precondition$;

CREATE FUNCTION public.p6one_hr_onboarding_record_access(p_organization_id uuid,p_manager_id uuid,p_action text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off
AS $function$
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p_organization_id IS NULL OR p_action IS NULL OR p_action NOT IN ('READ','WRITE') THEN RETURN false; END IF;
 IF p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources',p_action,'tenant',NULL) IS NOT TRUE THEN RETURN false; END IF;
 RETURN public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS TRUE OR EXISTS (
   SELECT 1 FROM public.hr_employees e WHERE e.id=p_manager_id AND e.organization_id=p_organization_id
   AND e.user_id=auth.uid() AND e.is_active
 );
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_onboarding_record_access(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_onboarding_record_access(uuid,uuid,text) TO authenticated;
GRANT SELECT ON public.hr_onboarding_plans TO authenticated;
CREATE POLICY rh_onboarding_governed_read ON public.hr_onboarding_plans FOR SELECT TO authenticated
 USING (public.p6one_hr_onboarding_record_access(organization_id,manager_employee_id,'READ'));

CREATE FUNCTION public.p6one_hr_onboarding_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE subject_user uuid; item jsonb; applicable integer:=0; done integer:=0; owner_id uuid; structure_changed boolean:=false;
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_WRITE_DENIED'; END IF;
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM unnest(ARRAY[NEW.manager_employee_id,NEW.recruiter_employee_id]) person_id WHERE person_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=person_id AND organization_id=NEW.organization_id)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_REFERENCE_DENIED'; END IF;
 IF NEW.manager_employee_id IS NULL OR NEW.start_date IS NULL OR NEW.target_end_date IS NULL OR NEW.target_end_date<NEW.start_date OR jsonb_typeof(NEW.checklist_items) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.checklist_items)>200 THEN RAISE EXCEPTION 'RH_ONBOARDING_PERIOD_ITEMS_REQUIRED'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id OR NEW.employee_id<>OLD.employee_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at<>OLD.created_at) THEN RAISE EXCEPTION 'RH_ONBOARDING_IDENTITY_IMMUTABLE'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status IS NULL OR NEW.status NOT IN('draft','prepared') THEN RAISE EXCEPTION 'RH_ONBOARDING_INITIAL_STATE_REQUIRED'; END IF;
  NEW.created_by:=auth.uid(); NEW.created_at:=clock_timestamp(); NEW.archived_at:=NULL; NEW.manager_validation_status:='to_do'; NEW.hr_validation_status:='to_do'; NEW.probation_validation_status:='to_do';
 ELSIF OLD.status='completed' AND (to_jsonb(NEW)-ARRAY['archived_at','updated_at','updated_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['archived_at','updated_at','updated_by']) THEN RAISE EXCEPTION 'RH_ONBOARDING_COMPLETED_IMMUTABLE';
 END IF;
 IF TG_OP='UPDATE' AND NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_ARCHIVE_AUTHORITY_REQUIRED'; END IF;
 IF TG_OP='UPDATE' AND NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NEW.archived_at IS NOT NULL THEN NEW.archived_at:=clock_timestamp(); END IF;
 IF TG_OP='UPDATE' AND OLD.status<>'completed' AND ROW(NEW.checklist_items,NEW.start_date,NEW.target_end_date,NEW.manager_employee_id) IS DISTINCT FROM ROW(OLD.checklist_items,OLD.start_date,OLD.target_end_date,OLD.manager_employee_id) THEN
  structure_changed:=true;
  NEW.manager_validation_status:='to_do'; NEW.hr_validation_status:='to_do'; NEW.probation_validation_status:='to_do';
 END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.checklist_items) LOOP
  IF jsonb_typeof(item)<>'object' OR nullif(btrim(item->>'label'),'') IS NULL OR coalesce(item->>'status','') NOT IN('todo','done','not_applicable','OK','NOK','NA') THEN RAISE EXCEPTION 'RH_ONBOARDING_STEP_INVALID'; END IF;
  owner_id:=nullif(item->>'owner_employee_id','')::uuid;
  IF owner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=owner_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_STEP_OWNER_DENIED'; END IF;
  IF nullif(item->>'due_date','') IS NOT NULL AND ((item->>'due_date')::date<NEW.start_date OR (item->>'due_date')::date>NEW.target_end_date) THEN RAISE EXCEPTION 'RH_ONBOARDING_STEP_PERIOD_INVALID'; END IF;
  IF item->>'status' NOT IN('not_applicable','NA') THEN applicable:=applicable+1; END IF;
  IF item->>'status' IN('done','OK') THEN done:=done+1; END IF;
  IF item->>'status' IN('done','OK') AND item->>'requires_proof'='true' AND nullif(btrim(item->>'proof_reference'),'') IS NULL THEN RAISE EXCEPTION 'RH_ONBOARDING_STEP_PROOF_REQUIRED'; END IF;
  IF NEW.status='completed' AND item->>'status' NOT IN('not_applicable','NA') AND (owner_id IS NULL OR nullif(item->>'due_date','') IS NULL) THEN RAISE EXCEPTION 'RH_ONBOARDING_CLOSURE_OWNER_DATE_REQUIRED'; END IF;
 END LOOP;
 NEW.progress_percent:=CASE WHEN applicable=0 THEN 0 ELSE round(done*100.0/applicable,2) END;
 IF TG_OP='UPDATE' AND NOT structure_changed AND NEW.manager_validation_status IS DISTINCT FROM OLD.manager_validation_status THEN
  IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') OR NEW.manager_validation_status IS NULL OR NEW.manager_validation_status NOT IN('to_do','validated','rejected') OR nullif(btrim(NEW.onboarding_decision_note),'') IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_MANAGER_AUTHORITY_REQUIRED'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND NOT structure_changed AND (NEW.hr_validation_status IS DISTINCT FROM OLD.hr_validation_status OR NEW.probation_validation_status IS DISTINCT FROM OLD.probation_validation_status) THEN
  IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') OR NEW.hr_validation_status IS NULL OR NEW.probation_validation_status IS NULL OR NEW.hr_validation_status NOT IN('to_do','validated','rejected') OR NEW.probation_validation_status NOT IN('to_do','validated','rejected') OR nullif(btrim(NEW.onboarding_decision_note),'') IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_HR_AUTHORITY_REQUIRED'; END IF;
 END IF;
 IF NEW.status='completed' AND (applicable=0 OR done<>applicable OR NEW.manager_employee_id IS NULL OR NEW.manager_employee_id=NEW.employee_id OR NEW.manager_validation_status<>'validated' OR NEW.hr_validation_status<>'validated') THEN RAISE EXCEPTION 'RH_ONBOARDING_CLOSURE_EVIDENCE_REQUIRED'; END IF;
 NEW.updated_by:=auth.uid(); NEW.updated_at:=clock_timestamp(); RETURN NEW;
END $$;
CREATE FUNCTION public.p6one_hr_onboarding_step_dates_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; field text; value text; planned date; completed date;
BEGIN
 FOR item IN SELECT element.item FROM jsonb_array_elements(NEW.checklist_items) AS element(item) LOOP
  planned:=NULL; completed:=NULL;
  FOREACH field IN ARRAY ARRAY['planned_start_date','completed_date'] LOOP
   value:=nullif(item->>field,'');
   IF value IS NOT NULL THEN
    IF jsonb_typeof(item->field)<>'string' OR value!~'^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'RH_ONBOARDING_STEP_DATE_INVALID'; END IF;
    IF field='planned_start_date' THEN planned:=value::date; ELSE completed:=value::date; END IF;
   END IF;
  END LOOP;
  IF planned IS NOT NULL AND (planned<NEW.start_date OR planned>NEW.target_end_date OR (nullif(item->>'due_date','') IS NOT NULL AND planned>(item->>'due_date')::date)) THEN RAISE EXCEPTION 'RH_ONBOARDING_STEP_START_INVALID'; END IF;
  IF completed IS NOT NULL AND (completed<NEW.start_date OR completed>CURRENT_DATE OR item->>'status' NOT IN('done','OK')) THEN RAISE EXCEPTION 'RH_ONBOARDING_STEP_COMPLETION_DATE_INVALID'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE FUNCTION public.p6one_hr_onboarding_tutoring_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; old_item jsonb; body jsonb; old_body jsonb; output jsonb:='[]';
 decision text; old_decision text; subject_user uuid; ref uuid; content_changed boolean;
BEGIN
 IF TG_TABLE_SCHEMA<>'public' OR TG_TABLE_NAME<>'hr_onboarding_plans' THEN RAISE EXCEPTION 'RH_TUTORING_CONTEXT_INVALID'; END IF;
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_WRITE_DENIED'; END IF;
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_RESOURCE_DENIED'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.checklist_items) LOOP
  IF item->'tutoring' IS NULL OR item->'tutoring'='null'::jsonb THEN output:=output||jsonb_build_array(item); CONTINUE; END IF;
  body:=item->'tutoring'; old_item:=NULL; old_body:='{}';
  IF jsonb_typeof(body)<>'object' OR nullif(item->>'id','') IS NULL OR
     EXISTS(SELECT 1 FROM jsonb_object_keys(body) k WHERE k<>ALL(ARRAY['objective','expected_knowledge','importance','project_id','skill_ids','decision','decision_note','validated_by','validated_at'])) THEN RAISE EXCEPTION 'RH_TUTORING_FIELDS_INVALID'; END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(NEW.checklist_items) i WHERE i->>'id'=item->>'id')<>1 THEN RAISE EXCEPTION 'RH_TUTORING_STEP_ID_AMBIGUOUS'; END IF;
  IF TG_OP='UPDATE' THEN
   SELECT value INTO old_item FROM jsonb_array_elements(OLD.checklist_items) WHERE value->>'id'=item->>'id';
   old_body:=coalesce(nullif(old_item->'tutoring','null'::jsonb),'{}'::jsonb);
  END IF;
  IF jsonb_typeof(body->'objective') IS DISTINCT FROM 'string' OR jsonb_typeof(body->'expected_knowledge') IS DISTINCT FROM 'string' OR
     nullif(btrim(body->>'objective'),'') IS NULL OR nullif(btrim(body->>'expected_knowledge'),'') IS NULL OR
     length(body->>'objective')>4000 OR length(body->>'expected_knowledge')>4000 OR length(coalesce(body->>'decision_note',''))>4000 OR
     coalesce(body->>'importance','')<>ALL(ARRAY['normal','important','critical']) OR
     jsonb_typeof(body->'skill_ids') IS DISTINCT FROM 'array' OR jsonb_array_length(body->'skill_ids')>50 THEN RAISE EXCEPTION 'RH_TUTORING_VALUES_INVALID'; END IF;
  ref:=nullif(body->>'project_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=ref AND organization_id=NEW.organization_id AND public.p6one_authorize(NEW.organization_id,'projects','READ','project',ref) IS TRUE) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_PROJECT_DENIED'; END IF;
  FOR ref IN SELECT DISTINCT value::uuid FROM jsonb_array_elements_text(body->'skill_ids') LOOP
   IF NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_SKILL_DENIED'; END IF;
  END LOOP;
  decision:=coalesce(body->>'decision','pending');old_decision:=coalesce(old_body->>'decision','pending');
  IF decision<>ALL(ARRAY['pending','validated','with_reservations','rejected']) THEN RAISE EXCEPTION 'RH_TUTORING_DECISION_INVALID'; END IF;
  -- Client never writes an actor or timestamp. Exact existing stamps may round-trip.
  IF (body->'validated_by') IS DISTINCT FROM (old_body->'validated_by') OR (body->'validated_at') IS DISTINCT FROM (old_body->'validated_at') THEN
   IF coalesce(body->>'validated_by','')<>'' OR coalesce(body->>'validated_at','')<>'' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_SERVER_ATTESTATION_ONLY'; END IF;
  END IF;
  content_changed:=(item-'tutoring') IS DISTINCT FROM (old_item-'tutoring') OR
    (body-ARRAY['decision','decision_note','validated_by','validated_at']) IS DISTINCT FROM (old_body-ARRAY['decision','decision_note','validated_by','validated_at']);
  IF content_changed AND old_decision<>'pending' THEN decision:='pending'; END IF;
  IF decision IS DISTINCT FROM old_decision AND decision<>'pending' THEN
   IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_TUTORING_INDEPENDENT_AUTHORITY_REQUIRED'; END IF;
   IF nullif(item->>'owner_employee_id','') IS NULL OR (decision IN('with_reservations','rejected') AND nullif(btrim(body->>'decision_note'),'') IS NULL) THEN RAISE EXCEPTION 'RH_TUTORING_DECISION_EVIDENCE_REQUIRED'; END IF;
   body:=body||jsonb_build_object('validated_by',auth.uid(),'validated_at',clock_timestamp());
  ELSIF decision='pending' THEN body:=body-ARRAY['validated_by','validated_at'];
  ELSE body:=body||jsonb_strip_nulls(jsonb_build_object('validated_by',old_body->'validated_by','validated_at',old_body->'validated_at'));
  END IF;
  IF NEW.status='completed' AND item->>'status' NOT IN('not_applicable','NA') AND decision NOT IN('validated','with_reservations') THEN RAISE EXCEPTION 'RH_TUTORING_CLOSURE_VALIDATION_REQUIRED'; END IF;
  output:=output||jsonb_build_array(item||jsonb_build_object('tutoring',body||jsonb_build_object('decision',decision)));
 END LOOP;
 NEW.checklist_items:=output;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_onboarding_boundary(),public.p6one_hr_onboarding_step_dates_boundary(),public.p6one_hr_onboarding_tutoring_boundary() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER rh_onboarding_boundary BEFORE INSERT OR UPDATE ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_onboarding_boundary();
CREATE TRIGGER rh_onboarding_step_dates_boundary BEFORE INSERT OR UPDATE OF checklist_items,start_date,target_end_date ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_onboarding_step_dates_boundary();
CREATE TRIGGER rh_onboarding_tutoring_boundary BEFORE INSERT OR UPDATE OF checklist_items,status ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_onboarding_tutoring_boundary();

CREATE FUNCTION public.p6one_hr_save_onboarding(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog SET row_security=off
AS $function$
DECLARE
 v_before public.hr_onboarding_plans%ROWTYPE;
 v_input public.hr_onboarding_plans%ROWTYPE;
 v_after public.hr_onboarding_plans%ROWTYPE;
 v_insert boolean;
 v_fields constant text[]:=ARRAY[
   'employee_id','manager_employee_id','recruiter_employee_id','start_date','target_end_date',
   'status','risk_level','notes','checklist_items','manager_validation_status','hr_validation_status',
   'probation_validation_status','onboarding_decision_note','onboarding_risk_comment','archived_at'
 ];
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p_organization_id IS NULL OR p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_organization_id,'resources','WRITE','tenant',NULL) IS NOT TRUE THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_WRITE_DENIED';
 END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR p_values='{}'::jsonb THEN
   RAISE EXCEPTION 'RH_ONBOARDING_FIELDS_INVALID';
 END IF;
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT (k=ANY(v_fields))) THEN
   RAISE EXCEPTION 'RH_ONBOARDING_FIELDS_INVALID';
 END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('hr:onboarding:'||p_organization_id::text||':'||p_id::text,0));
 SELECT * INTO v_before FROM public.hr_onboarding_plans WHERE organization_id=p_organization_id AND id=p_id FOR UPDATE;
 v_insert:=NOT FOUND;
 IF v_insert THEN
   IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'RH_ONBOARDING_CONCURRENT_UPDATE'; END IF;
   IF public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS NOT TRUE THEN
     RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_CREATE_DENIED';
   END IF;
   v_input:=jsonb_populate_record(NULL::public.hr_onboarding_plans,p_values);
   IF v_input.archived_at IS NOT NULL
    OR coalesce(v_input.manager_validation_status,'to_do')<>'to_do'
    OR coalesce(v_input.hr_validation_status,'to_do')<>'to_do'
    OR coalesce(v_input.probation_validation_status,'to_do')<>'to_do' THEN
     RAISE EXCEPTION 'RH_ONBOARDING_INITIAL_STATE_REQUIRED';
   END IF;
 ELSE
   IF public.p6one_hr_onboarding_record_access(p_organization_id,v_before.manager_employee_id,'WRITE') IS NOT TRUE THEN
     RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_WRITE_DENIED';
   END IF;
   IF p_expected_updated_at IS NULL OR v_before.updated_at IS DISTINCT FROM p_expected_updated_at THEN
     RAISE EXCEPTION 'RH_ONBOARDING_CONCURRENT_UPDATE';
   END IF;
   v_input:=jsonb_populate_record(v_before,p_values);
   IF v_input.employee_id IS DISTINCT FROM v_before.employee_id THEN RAISE EXCEPTION 'RH_ONBOARDING_IDENTITY_IMMUTABLE'; END IF;
   IF v_input.manager_employee_id IS DISTINCT FROM v_before.manager_employee_id
    AND public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS NOT TRUE THEN
     RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_ASSIGNEE_AUTHORITY_REQUIRED';
   END IF;
   IF v_before.archived_at IS NOT NULL AND p_values IS DISTINCT FROM '{"archived_at":null}'::jsonb THEN
     RAISE EXCEPTION 'RH_ONBOARDING_ARCHIVED_IMMUTABLE';
   END IF;
   IF v_input.status='archived' AND v_before.status IS DISTINCT FROM 'archived' THEN
     RAISE EXCEPTION 'RH_ONBOARDING_USE_ARCHIVAL_ACTION';
   END IF;
 END IF;
 IF v_input.employee_id IS NULL OR v_input.manager_employee_id IS NULL THEN RAISE EXCEPTION 'RH_ONBOARDING_REFERENCE_REQUIRED'; END IF;

 IF v_insert OR (v_before.archived_at IS NOT NULL AND v_input.archived_at IS NULL) THEN
   PERFORM pg_advisory_xact_lock(hashtextextended('hr:onboarding:employee:'||p_organization_id::text||':'||v_input.employee_id::text,0));
   IF EXISTS (
     SELECT 1 FROM public.hr_onboarding_plans WHERE organization_id=p_organization_id
      AND employee_id=v_input.employee_id AND archived_at IS NULL AND id<>p_id
   ) THEN RAISE EXCEPTION 'RH_ONBOARDING_ACTIVE_PLAN_EXISTS'; END IF;
 END IF;

 IF v_insert THEN
   INSERT INTO public.hr_onboarding_plans (
     id,organization_id,employee_id,manager_employee_id,recruiter_employee_id,start_date,target_end_date,
     status,risk_level,notes,checklist_items,onboarding_risk_comment
   ) VALUES (
     p_id,p_organization_id,v_input.employee_id,v_input.manager_employee_id,v_input.recruiter_employee_id,
     v_input.start_date,v_input.target_end_date,coalesce(v_input.status,'draft'),coalesce(v_input.risk_level,'normal'),
     v_input.notes,coalesce(v_input.checklist_items,'[]'::jsonb),v_input.onboarding_risk_comment
   ) ON CONFLICT DO NOTHING RETURNING * INTO v_after;
   IF NOT FOUND THEN RAISE EXCEPTION 'RH_ONBOARDING_CONCURRENT_UPDATE'; END IF;
 ELSE
   UPDATE public.hr_onboarding_plans SET
     manager_employee_id=v_input.manager_employee_id,recruiter_employee_id=v_input.recruiter_employee_id,
     start_date=v_input.start_date,target_end_date=v_input.target_end_date,status=v_input.status,
     risk_level=v_input.risk_level,notes=v_input.notes,checklist_items=v_input.checklist_items,
     manager_validation_status=v_input.manager_validation_status,hr_validation_status=v_input.hr_validation_status,
     probation_validation_status=v_input.probation_validation_status,onboarding_decision_note=v_input.onboarding_decision_note,
     onboarding_risk_comment=v_input.onboarding_risk_comment,archived_at=v_input.archived_at
   WHERE organization_id=p_organization_id AND id=p_id RETURNING * INTO STRICT v_after;
 END IF;
 INSERT INTO public.hr_audit_logs (organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES(p_organization_id,v_after.employee_id,'onboarding',p_id,
   CASE WHEN v_insert THEN 'created' WHEN v_after.archived_at IS NOT NULL AND v_before.archived_at IS NULL THEN 'archived'
     WHEN v_after.archived_at IS NULL AND v_before.archived_at IS NOT NULL THEN 'reactivated' ELSE 'updated' END,
   CASE WHEN NOT v_insert THEN to_jsonb(v_before) END,to_jsonb(v_after),auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_operational_hr'));
 RETURN v_after.id;
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_onboarding(uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_onboarding(uuid,uuid,timestamptz,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
