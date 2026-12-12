BEGIN;
SET LOCAL lock_timeout='5s';

-- Restore only the closed Review workflow and preserve existing data/indexes.
DO $guard$
BEGIN
 IF to_regnamespace('p6one_hr_review_private') IS NOT NULL
 OR EXISTS(SELECT FROM pg_policy WHERE polrelid IN ('public.hr_review_items'::regclass,'public.hr_review_cycles'::regclass))
 OR (SELECT count(*) FROM pg_class WHERE oid IN ('public.hr_review_items'::regclass,'public.hr_review_cycles'::regclass) AND relrowsecurity)<>2
 OR EXISTS(SELECT FROM pg_trigger WHERE tgrelid IN ('public.hr_review_items'::regclass,'public.hr_review_cycles'::regclass) AND NOT tgisinternal)
 OR to_regprocedure('public.p6one_hr_save_review(uuid,uuid,timestamptz,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_review_boundary()') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_review_cycle_boundary()') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_review_structured_goals_boundary()') IS NOT NULL
 OR to_regclass('public.ux_hr_review_items_active_employee_year') IS NULL
 THEN RAISE EXCEPTION 'RH_REVIEW_PREREQUISITE_DRIFT'; END IF;
END
$guard$;

CREATE SCHEMA p6one_hr_review_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA p6one_hr_review_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_hr_review_private TO authenticated;

CREATE FUNCTION p6one_hr_review_private.scope_ok(p_tenant uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT (auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
  AND p6one_session_read.require_active(true) IS NOT NULL
  AND public.is_organization_member(p_tenant)
  AND public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL)
  AND p_permission IN ('READ','WRITE')
  AND public.p6one_authorize(p_tenant,'resources',p_permission,'tenant',NULL)) IS TRUE;
$fn$;
CREATE FUNCTION p6one_hr_review_private.hr_authority(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT (public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin')
  AND public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL)
  AND public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant)) IS TRUE;
$fn$;
CREATE FUNCTION p6one_hr_review_private.direct_manager(p_tenant uuid,p_subject uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT EXISTS(
  SELECT FROM public.hr_employees e WHERE (e.organization_id,e.id)=(p_tenant,p_subject)
   AND e.manager_employee_id=public.current_hr_employee_id(p_tenant) AND e.user_id IS DISTINCT FROM auth.uid()
 );
$fn$;
CREATE FUNCTION p6one_hr_review_private.can_read_subject(p_tenant uuid,p_subject uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p6one_hr_review_private.scope_ok(p_tenant,'READ') AND (
  p_subject IS NOT NULL AND p_subject=public.current_hr_employee_id(p_tenant)
  OR p6one_hr_review_private.direct_manager(p_tenant,p_subject)
  OR p6one_hr_review_private.hr_authority(p_tenant)
 ) IS TRUE;
$fn$;
CREATE FUNCTION p6one_hr_review_private.can_write_subject(p_tenant uuid,p_subject uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p6one_hr_review_private.scope_ok(p_tenant,'WRITE') AND p6one_hr_review_private.can_read_subject(p_tenant,p_subject);
$fn$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_hr_review_private FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_hr_review_private.scope_ok(uuid,text),
 p6one_hr_review_private.can_read_subject(uuid,uuid),p6one_hr_review_private.can_write_subject(uuid,uuid) TO authenticated;

CREATE POLICY rh_review_cycle_read_v112 ON public.hr_review_cycles FOR SELECT TO authenticated
 USING(p6one_hr_review_private.scope_ok(organization_id,'READ'));
CREATE POLICY rh_review_cycle_insert_v112 ON public.hr_review_cycles FOR INSERT TO authenticated
 WITH CHECK(p6one_hr_review_private.scope_ok(organization_id,'WRITE') AND review_type='annual' AND created_by=auth.uid());

CREATE POLICY rh_review_item_read_v112 ON public.hr_review_items FOR SELECT TO authenticated
 USING(p6one_hr_review_private.can_read_subject(organization_id,employee_id));
CREATE POLICY rh_review_item_insert_v112 ON public.hr_review_items FOR INSERT TO authenticated
 WITH CHECK(p6one_hr_review_private.can_write_subject(organization_id,employee_id) AND status='in_progress' AND created_by=auth.uid());
CREATE POLICY rh_review_item_update_v112 ON public.hr_review_items FOR UPDATE TO authenticated
 USING(p6one_hr_review_private.can_write_subject(organization_id,employee_id))
 WITH CHECK(p6one_hr_review_private.can_write_subject(organization_id,employee_id));

CREATE OR REPLACE FUNCTION p6one_hr_review_private.audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE item jsonb; kind text;
BEGIN
 item:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 kind:=CASE TG_TABLE_NAME WHEN 'hr_onboarding_plans' THEN 'onboarding' WHEN 'hr_review_items' THEN 'review' WHEN 'hr_review_cycles' THEN 'review_cycle' END;
 IF kind IS NULL THEN RAISE EXCEPTION 'RH_OPERATIONAL_AUDIT_SCOPE'; END IF;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES((item->>'organization_id')::uuid,(item->>'employee_id')::uuid,kind,(item->>'id')::uuid,CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'updated' ELSE 'deleted' END,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END,auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_operational_hr'));
 RETURN NULL;
END $$;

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

CREATE OR REPLACE FUNCTION public.p6one_hr_review_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE subject_user uuid; canonical_manager uuid; next_state text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_WRITE_DENIED'; END IF;
 SELECT user_id,manager_employee_id INTO subject_user,canonical_manager FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF TG_OP='INSERT' AND FOUND THEN
  NEW.manager_employee_id:=coalesce(NEW.manager_employee_id,canonical_manager);
  IF NEW.manager_employee_id IS DISTINCT FROM canonical_manager
   OR NEW.manager_comment IS NOT NULL OR NEW.global_rating IS NOT NULL OR NEW.completed_objective_count<>0
  THEN RAISE EXCEPTION 'RH_REVIEW_INITIAL_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
 END IF;
 IF NOT FOUND OR (NEW.manager_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.manager_employee_id AND organization_id=NEW.organization_id)) OR NOT EXISTS(SELECT 1 FROM public.hr_review_cycles WHERE id=NEW.cycle_id AND organization_id=NEW.organization_id AND period_start<=coalesce(NEW.interview_date,period_start) AND period_end>=coalesce(NEW.interview_date,period_end)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_REFERENCE_DENIED'; END IF;
 IF p6one_hr_review_private.can_write_subject(NEW.organization_id,NEW.employee_id) IS NOT TRUE THEN
  RAISE EXCEPTION 'RH_REVIEW_SUBJECT_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 IF TG_OP='UPDATE' AND (
   (NEW.manager_employee_id IS DISTINCT FROM OLD.manager_employee_id AND NEW.manager_employee_id IS DISTINCT FROM canonical_manager)
   OR (subject_user=auth.uid() AND ROW(NEW.manager_comment,NEW.global_rating,NEW.completed_objective_count)
      IS DISTINCT FROM ROW(OLD.manager_comment,OLD.global_rating,OLD.completed_objective_count))
 ) THEN RAISE EXCEPTION 'RH_REVIEW_INDEPENDENT_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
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
    IF NEW.status='manager_approved' THEN
     IF NEW.manager_employee_id IS DISTINCT FROM public.current_hr_employee_id(NEW.organization_id)
      OR p6one_hr_review_private.direct_manager(NEW.organization_id,NEW.employee_id) IS NOT TRUE
     THEN RAISE EXCEPTION 'RH_REVIEW_INDEPENDENT_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
     NEW.manager_validated_at:=clock_timestamp();
    END IF;
    IF NEW.status='hr_provisional' THEN
     IF p6one_hr_review_private.hr_authority(NEW.organization_id) IS NOT TRUE
      OR p6one_hr_review_private.direct_manager(NEW.organization_id,NEW.employee_id) IS TRUE
     THEN RAISE EXCEPTION 'RH_REVIEW_INDEPENDENT_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
     NEW.hr_validated_at:=clock_timestamp();
    END IF;
    IF NEW.status='completed' THEN
     IF p6one_hr_review_private.hr_authority(NEW.organization_id) IS NOT TRUE
      OR p6one_hr_review_private.direct_manager(NEW.organization_id,NEW.employee_id) IS TRUE
     THEN RAISE EXCEPTION 'RH_REVIEW_INDEPENDENT_AUTHORITY_REQUIRED' USING ERRCODE='42501'; END IF;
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

CREATE OR REPLACE FUNCTION public.p6one_hr_review_structured_goals_boundary()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE goals jsonb; item jsonb; ref uuid; ids uuid[]:='{}'; start_at date; due_at date; field text;
BEGIN
 IF TG_TABLE_SCHEMA<>'public' OR TG_TABLE_NAME<>'hr_review_items' THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_CONTEXT_INVALID'; END IF;
 goals:=NEW.review_details->'structured_goals';
 IF goals IS NULL OR goals='null'::jsonb THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND goals IS NOT DISTINCT FROM OLD.review_details->'structured_goals' THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_WRITE_DENIED'; END IF;
 IF jsonb_typeof(goals)<>'array' OR jsonb_array_length(goals)>100 THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_LIST_INVALID'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(goals) LOOP
  IF jsonb_typeof(item)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE k<>ALL(ARRAY['id','kind','title','expected_result','indicator','target_value','unit','start_date','due_date','owner_employee_id','project_id','skill_id','action_id','method'])) THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_FIELDS_INVALID'; END IF;
  ref:=nullif(item->>'id','')::uuid;
  IF ref IS NULL OR ref=ANY(ids) THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_ID_INVALID'; END IF; ids:=array_append(ids,ref);
  IF coalesce(item->>'kind','')<>ALL(ARRAY['objective','development','mobility']) OR jsonb_typeof(item->'title') IS DISTINCT FROM 'string' OR nullif(btrim(item->>'title'),'') IS NULL OR length(item->>'title')>300 OR jsonb_typeof(item->'expected_result') IS DISTINCT FROM 'string' OR nullif(btrim(item->>'expected_result'),'') IS NULL OR length(item->>'expected_result')>4000 OR length(coalesce(item->>'indicator',''))>1000 OR length(coalesce(item->>'unit',''))>40 THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_VALUES_INVALID'; END IF;
  IF jsonb_typeof(item->'indicator') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'unit') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_VALUES_INVALID'; END IF;
  IF item->'target_value' IS NOT NULL AND item->'target_value'<>'null'::jsonb THEN
   IF jsonb_typeof(item->'target_value')<>'number' OR nullif(btrim(item->>'unit'),'') IS NULL THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_TARGET_UNIT_REQUIRED'; END IF;
   IF abs((item->>'target_value')::numeric)>'1.7976931348623157e308'::numeric THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_TARGET_UNIT_REQUIRED'; END IF;
  END IF;
  FOREACH field IN ARRAY ARRAY['start_date','due_date'] LOOP
   IF jsonb_typeof(item->field) IS DISTINCT FROM 'string' OR (item->>field<>'' AND item->>field!~'^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_PERIOD_INVALID'; END IF;
  END LOOP;
  start_at:=nullif(item->>'start_date','')::date;due_at:=nullif(item->>'due_date','')::date;
  IF start_at IS NOT NULL AND due_at IS NOT NULL AND start_at>due_at THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_PERIOD_INVALID'; END IF;
  IF (item->>'method' IS NOT NULL AND item->>'method'<>ALL(ARRAY['tutoring','mentoring','documentation','shadowing','pair_working','internal_training','external_training','practice','reassessment','other_resource'])) OR (item->>'kind'='development' AND item->>'method' IS NULL) THEN RAISE EXCEPTION 'RH_REVIEW_GOALS_METHOD_REQUIRED'; END IF;
  ref:=nullif(item->>'owner_employee_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  ref:=nullif(item->>'project_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  ref:=nullif(item->>'skill_id','')::uuid;
  IF ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog WHERE id=ref AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  ref:=nullif(item->>'action_id','')::uuid;
  IF ref IS NOT NULL THEN
   IF to_regclass('public.project_actions') IS NULL THEN RAISE EXCEPTION 'RH_REVIEW_CANONICAL_ACTION_UNAVAILABLE'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.project_actions WHERE id=ref AND organization_id=NEW.organization_id AND (nullif(item->>'project_id','') IS NULL OR project_id=(item->>'project_id')::uuid)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_GOALS_REFERENCE_DENIED'; END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.p6one_hr_save_review(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE current_row public.hr_review_items; body public.hr_review_items; cycle uuid; affected integer;
 allowed constant text[]:=ARRAY['employee_id','manager_employee_id','review_year','interview_date','status','objective_count','completed_objective_count','global_rating','employee_comment','manager_comment','review_details','archived_at'];
BEGIN
 IF p6one_hr_review_private.scope_ok(p_organization_id,'WRITE') IS NOT TRUE THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_WRITE_DENIED'; END IF;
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
  VALUES (p_id,p_organization_id,cycle,body.employee_id,body.manager_employee_id,body.review_year,body.interview_date,'in_progress',
   coalesce(body.objective_count,0),coalesce(body.completed_objective_count,0),body.global_rating,body.employee_comment,body.manager_comment,coalesce(body.review_details,'{}'));
 ELSE
  UPDATE public.hr_review_items SET manager_employee_id=body.manager_employee_id,interview_date=body.interview_date,status=body.status,objective_count=body.objective_count,completed_objective_count=body.completed_objective_count,global_rating=body.global_rating,employee_comment=body.employee_comment,manager_comment=body.manager_comment,review_details=body.review_details,archived_at=body.archived_at WHERE id=p_id AND organization_id=p_organization_id;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT; IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_REVIEW_SAVE_DENIED'; END IF;
 RETURN p_id;
END $$;

REVOKE ALL ON FUNCTION p6one_hr_review_private.audit(),
 public.p6one_hr_review_boundary(),public.p6one_hr_review_cycle_boundary(),
 public.p6one_hr_review_structured_goals_boundary() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6one_hr_save_review(uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_review(uuid,uuid,timestamptz,jsonb) TO authenticated;

CREATE TRIGGER rh_review_audit_v112 AFTER INSERT OR UPDATE ON public.hr_review_items FOR EACH ROW EXECUTE FUNCTION p6one_hr_review_private.audit();
CREATE TRIGGER rh_review_cycle_audit_v112 AFTER INSERT OR UPDATE ON public.hr_review_cycles FOR EACH ROW EXECUTE FUNCTION p6one_hr_review_private.audit();
CREATE TRIGGER rh_review_boundary_v112 BEFORE INSERT OR UPDATE ON public.hr_review_items FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_review_boundary();
CREATE TRIGGER rh_review_cycle_boundary_v112 BEFORE INSERT OR UPDATE ON public.hr_review_cycles FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_review_cycle_boundary();
CREATE TRIGGER rh_review_structured_goals_boundary_v112 BEFORE INSERT OR UPDATE OF review_details ON public.hr_review_items FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_review_structured_goals_boundary();
NOTIFY pgrst,'reload schema';
COMMIT;
