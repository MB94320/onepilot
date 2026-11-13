BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Same canonical tenant, resource master, authorization decision and server
-- ledger as the rest of P6ONE. The disposable database is only a proof target.
-- Canonical permission grants must work without a legacy role-name shortcut.
-- Both bounds and ACL are installed here, not inherited from a recipe import.
-- Identifiers below are drawn only from this fixed product-object allowlist.
DO $$ DECLARE table_name text; BEGIN FOREACH table_name IN ARRAY ARRAY['hr_onboarding_plans','hr_review_items','hr_review_cycles'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',table_name);
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon',table_name);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE ON public.%I TO authenticated',table_name);
 EXECUTE format('REVOKE DELETE ON public.%I FROM authenticated',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_operational_read ON public.%I',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_operational_insert ON public.%I',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_operational_update ON public.%I',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_operational_delete ON public.%I',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_canonical_read ON public.%I',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_canonical_insert ON public.%I',table_name);
 EXECUTE format('DROP POLICY IF EXISTS rh_canonical_update ON public.%I',table_name);
 EXECUTE format('CREATE POLICY rh_operational_read ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''READ''))',table_name);
 EXECUTE format('CREATE POLICY rh_operational_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',table_name);
 EXECUTE format('CREATE POLICY rh_operational_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE'')) WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',table_name);
 EXECUTE format('CREATE POLICY rh_operational_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE''))',table_name);
 EXECUTE format('CREATE POLICY rh_canonical_read ON public.%I FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''READ''))',table_name);
 EXECUTE format('CREATE POLICY rh_canonical_insert ON public.%I FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',table_name);
 EXECUTE format('CREATE POLICY rh_canonical_update ON public.%I FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE'')) WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',table_name);
END LOOP; END $$;

ALTER TABLE public.hr_audit_logs DROP CONSTRAINT IF EXISTS hr_audit_logs_entity_type_check;
ALTER TABLE public.hr_audit_logs ADD CONSTRAINT hr_audit_logs_entity_type_check CHECK(entity_type IN('employee','contract','time_activity','skill_assessment','onboarding','review','review_cycle'));

CREATE OR REPLACE FUNCTION public.p6one_hr_operational_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; kind text;
BEGIN
 item:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 kind:=CASE TG_TABLE_NAME WHEN 'hr_onboarding_plans' THEN 'onboarding' WHEN 'hr_review_items' THEN 'review' WHEN 'hr_review_cycles' THEN 'review_cycle' END;
 IF kind IS NULL THEN RAISE EXCEPTION 'RH_OPERATIONAL_AUDIT_SCOPE'; END IF;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES((item->>'organization_id')::uuid,(item->>'employee_id')::uuid,kind,(item->>'id')::uuid,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'updated' ELSE 'deleted' END,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_operational_hr'));
 RETURN NULL;
END $$;
ALTER FUNCTION public.p6one_hr_operational_audit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_operational_audit() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_onboarding_audit ON public.hr_onboarding_plans;
CREATE TRIGGER rh_onboarding_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_operational_audit();
DROP TRIGGER IF EXISTS rh_review_audit ON public.hr_review_items;
CREATE TRIGGER rh_review_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_review_items FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_operational_audit();
DROP TRIGGER IF EXISTS rh_review_cycle_audit ON public.hr_review_cycles;
CREATE TRIGGER rh_review_cycle_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_review_cycles FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_operational_audit();

CREATE OR REPLACE FUNCTION public.p6one_hr_review_cycle_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_WRITE_DENIED'; END IF;
 IF NEW.period_start IS NULL OR NEW.period_end IS NULL OR NEW.period_end<NEW.period_start OR nullif(btrim(NEW.name),'') IS NULL THEN RAISE EXCEPTION 'RH_REVIEW_CYCLE_PERIOD_REQUIRED'; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'RH_REVIEW_CYCLE_IDENTITY_IMMUTABLE'; END IF;
  IF ROW(NEW.period_start,NEW.period_end,NEW.review_type) IS DISTINCT FROM ROW(OLD.period_start,OLD.period_end,OLD.review_type) AND EXISTS(SELECT 1 FROM public.hr_review_items WHERE cycle_id=OLD.id) THEN RAISE EXCEPTION 'RH_REVIEW_USED_CYCLE_IMMUTABLE'; END IF;
 ELSE NEW.created_by:=auth.uid(); NEW.created_at:=clock_timestamp(); END IF;
 NEW.updated_by:=auth.uid(); NEW.updated_at:=clock_timestamp(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_review_cycle_boundary() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_review_cycle_boundary ON public.hr_review_cycles;
CREATE TRIGGER rh_review_cycle_boundary BEFORE INSERT OR UPDATE ON public.hr_review_cycles FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_review_cycle_boundary();

CREATE OR REPLACE FUNCTION public.p6one_hr_review_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE subject_user uuid; next_state text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_WRITE_DENIED'; END IF;
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND OR (NEW.manager_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.manager_employee_id AND organization_id=NEW.organization_id)) OR NOT EXISTS(SELECT 1 FROM public.hr_review_cycles WHERE id=NEW.cycle_id AND organization_id=NEW.organization_id AND period_start<=coalesce(NEW.interview_date,period_start) AND period_end>=coalesce(NEW.interview_date,period_end)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_REFERENCE_DENIED'; END IF;
 IF NEW.objective_count<0 OR NEW.completed_objective_count<0 OR NEW.completed_objective_count>NEW.objective_count OR (NEW.global_rating IS NOT NULL AND (NEW.global_rating<0 OR NEW.global_rating>5 OR NEW.global_rating::text IN('NaN','Infinity','-Infinity'))) OR jsonb_typeof(NEW.review_details)<>'object' THEN RAISE EXCEPTION 'RH_REVIEW_VALUES_INVALID'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'in_progress' THEN RAISE EXCEPTION 'RH_REVIEW_INITIAL_STATE_REQUIRED'; END IF;
  NEW.created_by:=auth.uid(); NEW.created_at:=clock_timestamp();
  NEW.employee_validated_at:=NULL; NEW.sent_to_manager_at:=NULL; NEW.manager_validated_at:=NULL; NEW.hr_validated_at:=NULL; NEW.completed_at:=NULL; NEW.archived_at:=NULL;
 ELSE
  NEW.review_details:=(NEW.review_details-ARRAY['employee_validation','manager_validation','hr_validation'])||jsonb_build_object('employee_validation',OLD.employee_validated_at IS NOT NULL,'manager_validation',OLD.manager_validated_at IS NOT NULL,'hr_validation',OLD.hr_validated_at IS NOT NULL);
  IF NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id OR NEW.employee_id<>OLD.employee_id OR NEW.cycle_id IS DISTINCT FROM OLD.cycle_id OR NEW.review_year<>OLD.review_year OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'RH_REVIEW_IDENTITY_IMMUTABLE'; END IF;
  IF ROW(NEW.employee_validated_at,NEW.sent_to_manager_at,NEW.manager_validated_at,NEW.hr_validated_at,NEW.completed_at) IS DISTINCT FROM ROW(OLD.employee_validated_at,OLD.sent_to_manager_at,OLD.manager_validated_at,OLD.hr_validated_at,OLD.completed_at) THEN RAISE EXCEPTION 'RH_REVIEW_SERVER_VALIDATION_ONLY'; END IF;
  IF OLD.status='completed' AND (to_jsonb(NEW)-ARRAY['archived_at','updated_at','updated_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['archived_at','updated_at','updated_by']) THEN RAISE EXCEPTION 'RH_REVIEW_COMPLETED_IMMUTABLE'; END IF;
  IF OLD.status IN('sent_to_manager','manager_approved','hr_provisional') AND NEW.status='in_progress' THEN
   IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') OR nullif(btrim(NEW.review_details->>'return_reason'),'') IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_RETURN_AUTHORITY_REASON_REQUIRED'; END IF;
   NEW.employee_validated_at:=NULL; NEW.sent_to_manager_at:=NULL; NEW.manager_validated_at:=NULL; NEW.hr_validated_at:=NULL; NEW.completed_at:=NULL;
  ELSE
   IF OLD.status IN('manager_approved','hr_provisional') AND (to_jsonb(NEW)-ARRAY['status','archived_at','updated_at','updated_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','archived_at','updated_at','updated_by']) THEN RAISE EXCEPTION 'RH_REVIEW_RETURN_BEFORE_EDIT'; END IF;
   IF OLD.status='sent_to_manager' AND (NEW.manager_employee_id IS DISTINCT FROM OLD.manager_employee_id OR NEW.employee_comment IS DISTINCT FROM OLD.employee_comment OR NEW.review_details IS DISTINCT FROM OLD.review_details OR NEW.objective_count<>OLD.objective_count) THEN RAISE EXCEPTION 'RH_REVIEW_RETURN_BEFORE_EDIT'; END IF;
   IF OLD.status='sent_to_manager' AND ROW(NEW.manager_comment,NEW.global_rating,NEW.completed_objective_count) IS DISTINCT FROM ROW(OLD.manager_comment,OLD.global_rating,OLD.completed_objective_count) AND (subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE')) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_INDEPENDENT_AUTHORITY_REQUIRED'; END IF;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
   next_state:=CASE OLD.status WHEN 'in_progress' THEN 'sent_to_manager' WHEN 'sent_to_manager' THEN 'manager_approved' WHEN 'manager_approved' THEN 'hr_provisional' WHEN 'hr_provisional' THEN 'completed' END;
   IF NEW.status='in_progress' AND OLD.status IN('sent_to_manager','manager_approved','hr_provisional') THEN next_state:='in_progress'; END IF;
   IF NEW.status IS DISTINCT FROM next_state THEN RAISE EXCEPTION 'RH_REVIEW_TRANSITION_INVALID'; END IF;
   IF NEW.status='sent_to_manager' THEN
    IF subject_user IS NULL THEN
     IF NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') OR nullif(btrim(NEW.review_details->>'assisted_preparation_reason'),'') IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_ASSISTED_PREPARATION_AUTHORITY_REASON_REQUIRED'; END IF;
     NEW.employee_validated_at:=NULL; NEW.sent_to_manager_at:=clock_timestamp();
    ELSE
     IF subject_user<>auth.uid() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_SELF_SUBMISSION_REQUIRED'; END IF;
     NEW.employee_validated_at:=clock_timestamp(); NEW.sent_to_manager_at:=NEW.employee_validated_at;
    END IF;
   ELSIF NEW.status<>'in_progress' THEN
    IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources',CASE WHEN NEW.status='manager_approved' THEN 'VALIDATE' ELSE 'APPROVE' END) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_INDEPENDENT_AUTHORITY_REQUIRED'; END IF;
    IF NEW.status='manager_approved' THEN NEW.manager_validated_at:=clock_timestamp(); END IF;
    IF NEW.status='hr_provisional' THEN NEW.hr_validated_at:=clock_timestamp(); END IF;
    IF NEW.status='completed' THEN
     IF NEW.interview_date IS NULL OR NEW.interview_date>CURRENT_DATE OR NEW.manager_validated_at IS NULL OR NEW.hr_validated_at IS NULL THEN RAISE EXCEPTION 'RH_REVIEW_COMPLETION_EVIDENCE_REQUIRED'; END IF;
     NEW.completed_at:=clock_timestamp();
    END IF;
   END IF;
  END IF;
  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_ARCHIVE_AUTHORITY_REQUIRED'; END IF;
  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NEW.archived_at IS NOT NULL THEN NEW.archived_at:=clock_timestamp(); END IF;
 END IF;
 -- A preparation payload cannot invent validation booleans or proof dates.
 NEW.review_details:=(NEW.review_details-ARRAY['employee_validation','manager_validation','hr_validation'])||jsonb_build_object('employee_validation',NEW.employee_validated_at IS NOT NULL,'manager_validation',NEW.manager_validated_at IS NOT NULL,'hr_validation',NEW.hr_validated_at IS NOT NULL);
 NEW.updated_by:=auth.uid(); NEW.updated_at:=clock_timestamp(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_review_boundary() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_review_boundary ON public.hr_review_items;
CREATE TRIGGER rh_review_boundary BEFORE INSERT OR UPDATE ON public.hr_review_items FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_review_boundary();
CREATE UNIQUE INDEX IF NOT EXISTS hr_review_one_active_year ON public.hr_review_items(organization_id,employee_id,review_year) WHERE archived_at IS NULL;

CREATE OR REPLACE FUNCTION public.p6one_hr_onboarding_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE subject_user uuid; item jsonb; applicable integer:=0; done integer:=0; owner_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_WRITE_DENIED'; END IF;
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM unnest(ARRAY[NEW.manager_employee_id,NEW.recruiter_employee_id]) person_id WHERE person_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=person_id AND organization_id=NEW.organization_id)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_REFERENCE_DENIED'; END IF;
 IF NEW.start_date IS NULL OR NEW.target_end_date IS NULL OR NEW.target_end_date<NEW.start_date OR jsonb_typeof(NEW.checklist_items) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.checklist_items)>200 THEN RAISE EXCEPTION 'RH_ONBOARDING_PERIOD_ITEMS_REQUIRED'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id OR NEW.employee_id<>OLD.employee_id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at<>OLD.created_at) THEN RAISE EXCEPTION 'RH_ONBOARDING_IDENTITY_IMMUTABLE'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status NOT IN('draft','prepared') THEN RAISE EXCEPTION 'RH_ONBOARDING_INITIAL_STATE_REQUIRED'; END IF;
  NEW.created_by:=auth.uid(); NEW.created_at:=clock_timestamp(); NEW.archived_at:=NULL; NEW.manager_validation_status:='to_do'; NEW.hr_validation_status:='to_do'; NEW.probation_validation_status:='to_do';
 ELSIF OLD.status='completed' AND (to_jsonb(NEW)-ARRAY['archived_at','updated_at','updated_by']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['archived_at','updated_at','updated_by']) THEN RAISE EXCEPTION 'RH_ONBOARDING_COMPLETED_IMMUTABLE';
 END IF;
 IF TG_OP='UPDATE' AND NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_ARCHIVE_AUTHORITY_REQUIRED'; END IF;
 IF TG_OP='UPDATE' AND NEW.archived_at IS DISTINCT FROM OLD.archived_at AND NEW.archived_at IS NOT NULL THEN NEW.archived_at:=clock_timestamp(); END IF;
 IF TG_OP='UPDATE' AND OLD.status<>'completed' AND ROW(NEW.checklist_items,NEW.start_date,NEW.target_end_date,NEW.manager_employee_id) IS DISTINCT FROM ROW(OLD.checklist_items,OLD.start_date,OLD.target_end_date,OLD.manager_employee_id) THEN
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
 IF TG_OP='UPDATE' AND NEW.manager_validation_status IS DISTINCT FROM OLD.manager_validation_status THEN
  IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','VALIDATE') OR NEW.manager_validation_status NOT IN('to_do','validated','rejected') OR nullif(btrim(NEW.onboarding_decision_note),'') IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_MANAGER_AUTHORITY_REQUIRED'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND (NEW.hr_validation_status IS DISTINCT FROM OLD.hr_validation_status OR NEW.probation_validation_status IS DISTINCT FROM OLD.probation_validation_status) THEN
  IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') OR NEW.hr_validation_status NOT IN('to_do','validated','rejected') OR NEW.probation_validation_status NOT IN('to_do','validated','rejected') OR nullif(btrim(NEW.onboarding_decision_note),'') IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_HR_AUTHORITY_REQUIRED'; END IF;
 END IF;
 IF NEW.status='completed' AND (applicable=0 OR done<>applicable OR NEW.manager_employee_id IS NULL OR NEW.manager_employee_id=NEW.employee_id OR NEW.manager_validation_status<>'validated' OR NEW.hr_validation_status<>'validated') THEN RAISE EXCEPTION 'RH_ONBOARDING_CLOSURE_EVIDENCE_REQUIRED'; END IF;
 NEW.updated_by:=auth.uid(); NEW.updated_at:=clock_timestamp(); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_onboarding_boundary() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_onboarding_boundary ON public.hr_onboarding_plans;
CREATE TRIGGER rh_onboarding_boundary BEFORE INSERT OR UPDATE ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_onboarding_boundary();

CREATE OR REPLACE FUNCTION public.p6one_hr_save_review(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE current_row public.hr_review_items; body public.hr_review_items; cycle uuid; affected integer;
 allowed constant text[]:=ARRAY['employee_id','manager_employee_id','review_year','interview_date','status','objective_count','completed_objective_count','global_rating','employee_comment','manager_comment','review_details','archived_at'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_WRITE_DENIED'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'RH_REVIEW_FIELDS_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_id::text,0));
 SELECT * INTO current_row FROM public.hr_review_items WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
 IF FOUND THEN
  IF p_expected_updated_at IS NULL OR current_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_REVIEW_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(current_row,p_values); cycle:=current_row.cycle_id;
  IF body.employee_id<>current_row.employee_id OR body.review_year<>current_row.review_year THEN RAISE EXCEPTION 'RH_REVIEW_IDENTITY_IMMUTABLE'; END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'RH_REVIEW_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(NULL::public.hr_review_items,p_values);
  IF body.employee_id IS NULL OR body.review_year IS NULL OR body.status IS DISTINCT FROM 'in_progress' THEN RAISE EXCEPTION 'RH_REVIEW_EXPLICIT_FIELDS_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||'annual_review'||body.review_year::text,0));
  IF (SELECT count(*) FROM public.hr_review_cycles WHERE organization_id=p_organization_id AND review_type='annual' AND period_start=make_date(body.review_year,1,1) AND period_end=make_date(body.review_year,12,31) AND archived_at IS NULL)>1 THEN RAISE EXCEPTION 'RH_REVIEW_CYCLE_AMBIGUOUS'; END IF;
  SELECT id INTO cycle FROM public.hr_review_cycles WHERE organization_id=p_organization_id AND review_type='annual' AND period_start=make_date(body.review_year,1,1) AND period_end=make_date(body.review_year,12,31) AND archived_at IS NULL;
  IF cycle IS NULL THEN INSERT INTO public.hr_review_cycles(organization_id,name,review_type,period_start,period_end,status,created_by,updated_by) VALUES(p_organization_id,'Campagne annuelle '||body.review_year,'annual',make_date(body.review_year,1,1),make_date(body.review_year,12,31),'open',auth.uid(),auth.uid()) RETURNING id INTO cycle; END IF;
 END IF;
 IF current_row.id IS NULL THEN
  INSERT INTO public.hr_review_items(id,organization_id,cycle_id,employee_id,manager_employee_id,review_year,interview_date,status,objective_count,completed_objective_count,global_rating,employee_comment,manager_comment,review_details)
  SELECT p_id,p_organization_id,cycle,body.employee_id,coalesce(body.manager_employee_id,e.manager_employee_id),body.review_year,body.interview_date,'in_progress',coalesce(body.objective_count,0),coalesce(body.completed_objective_count,0),body.global_rating,body.employee_comment,body.manager_comment,coalesce(body.review_details,'{}') FROM public.hr_employees e WHERE e.id=body.employee_id AND e.organization_id=p_organization_id;
 ELSE
  UPDATE public.hr_review_items SET manager_employee_id=body.manager_employee_id,interview_date=body.interview_date,status=body.status,objective_count=body.objective_count,completed_objective_count=body.completed_objective_count,global_rating=body.global_rating,employee_comment=body.employee_comment,manager_comment=body.manager_comment,review_details=body.review_details,archived_at=body.archived_at WHERE id=p_id AND organization_id=p_organization_id;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT; IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_SAVE_DENIED'; END IF;
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_review(uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_review(uuid,uuid,timestamptz,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.p6one_hr_save_onboarding(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE current_row public.hr_onboarding_plans; body public.hr_onboarding_plans; affected integer;
 allowed constant text[]:=ARRAY['employee_id','manager_employee_id','recruiter_employee_id','start_date','target_end_date','status','risk_level','notes','checklist_items','manager_validation_status','hr_validation_status','probation_validation_status','onboarding_decision_note','onboarding_risk_comment','archived_at'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_WRITE_DENIED'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'RH_ONBOARDING_FIELDS_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_id::text,0));
 SELECT * INTO current_row FROM public.hr_onboarding_plans WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
 IF FOUND THEN
  IF p_expected_updated_at IS NULL OR current_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_ONBOARDING_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(current_row,p_values);
  IF body.employee_id<>current_row.employee_id THEN RAISE EXCEPTION 'RH_ONBOARDING_IDENTITY_IMMUTABLE'; END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'RH_ONBOARDING_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(NULL::public.hr_onboarding_plans,p_values);
 END IF;
 IF current_row.id IS NULL THEN
  INSERT INTO public.hr_onboarding_plans(id,organization_id,employee_id,manager_employee_id,recruiter_employee_id,start_date,target_end_date,status,risk_level,notes,checklist_items)
  VALUES(p_id,p_organization_id,body.employee_id,body.manager_employee_id,body.recruiter_employee_id,body.start_date,body.target_end_date,coalesce(body.status,'draft'),coalesce(body.risk_level,'normal'),body.notes,coalesce(body.checklist_items,'[]'));
 ELSE
  UPDATE public.hr_onboarding_plans SET manager_employee_id=body.manager_employee_id,recruiter_employee_id=body.recruiter_employee_id,start_date=body.start_date,target_end_date=body.target_end_date,status=body.status,risk_level=body.risk_level,notes=body.notes,checklist_items=body.checklist_items,manager_validation_status=body.manager_validation_status,hr_validation_status=body.hr_validation_status,probation_validation_status=body.probation_validation_status,onboarding_decision_note=body.onboarding_decision_note,onboarding_risk_comment=body.onboarding_risk_comment,archived_at=body.archived_at WHERE id=p_id AND organization_id=p_organization_id;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT; IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ONBOARDING_SAVE_DENIED'; END IF;
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_onboarding(uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_onboarding(uuid,uuid,timestamptz,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
