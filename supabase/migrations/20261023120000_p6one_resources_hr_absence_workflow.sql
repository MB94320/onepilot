BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Existing P6ONE absence decision ledger, not a second HR audit engine.
-- No sensitive absence comment is copied to the broader resource activity view.
CREATE TABLE IF NOT EXISTS public.hr_absence_approvals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 request_id uuid NOT NULL REFERENCES public.hr_absence_requests(id) ON DELETE CASCADE,
 action text NOT NULL,previous_status text,next_status text NOT NULL,
 actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 actor_employee_id uuid REFERENCES public.hr_employees(id) ON DELETE SET NULL,
 actor_role text,comment text,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT IF EXISTS hr_absence_approvals_action_valid;
ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid CHECK(action IN('created','updated','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));
ALTER TABLE public.hr_absence_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hr_absence_approvals FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.hr_absence_approvals TO authenticated;
DROP POLICY IF EXISTS rh_absence_ledger_read ON public.hr_absence_approvals;
CREATE POLICY rh_absence_ledger_read ON public.hr_absence_approvals FOR SELECT TO authenticated
 USING(public.p6one_authorize(organization_id,'resources','READ') AND EXISTS(SELECT 1 FROM public.hr_absence_requests r WHERE r.id=request_id AND r.organization_id=hr_absence_approvals.organization_id));
-- The decision authority may read/write the scoped request, but still requires
-- canonical READ/WRITE restrictive policies installed by the RH boundary.
DROP POLICY IF EXISTS rh_absence_authority_read ON public.hr_absence_requests;
DROP POLICY IF EXISTS rh_absence_authority_write ON public.hr_absence_requests;
DROP POLICY IF EXISTS rh_absence_authority_insert ON public.hr_absence_requests;
CREATE POLICY rh_absence_authority_read ON public.hr_absence_requests FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,'resources','VALIDATE') OR public.p6one_authorize(organization_id,'resources','APPROVE'));
CREATE POLICY rh_absence_authority_write ON public.hr_absence_requests FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,'resources','VALIDATE') OR public.p6one_authorize(organization_id,'resources','APPROVE')) WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
CREATE POLICY rh_absence_authority_insert ON public.hr_absence_requests FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE') AND public.p6one_authorize(organization_id,'resources','APPROVE'));
REVOKE DELETE ON public.hr_absence_requests FROM authenticated;
-- One server authority stamps proof dates, after validating the transition.
DROP TRIGGER IF EXISTS hr_absence_requests_set_workflow_dates ON public.hr_absence_requests;
-- Do not fabricate annual entitlements or recalculate every employee's balances
-- as a side effect of an operational absence. Existing explicit balances remain.
DROP TRIGGER IF EXISTS hr_absence_recalculate_balances_v5_8_trigger ON public.hr_absence_requests;

-- Absence amounts use the same canonical dated contract/pattern/calendar sources
-- as resourceWorkloadEngine. This validates absence units, not a second capacity
-- or availability master. No country/week/weekly-hours fallback is permitted.
CREATE OR REPLACE FUNCTION public.calculate_hr_absence_amount(target_employee_id uuid,target_start_date date,target_end_date date,target_start_period text DEFAULT 'full_day',target_end_period text DEFAULT 'full_day')
 RETURNS TABLE(calendar_days numeric,working_days numeric,holiday_days numeric,non_working_days numeric,requested_amount numeric,holiday_calendar_id uuid,work_schedule_id uuid,contract_type_id uuid,calculation_details jsonb)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE person public.hr_employees; contract public.hr_employee_contracts; calendar uuid; calendar_candidates integer; day_date date; day_name text; pattern jsonb; day_pattern jsonb; schedule jsonb;
 morning numeric; afternoon numeric; nominal numeric; hours numeric; absent_hours numeric; fraction numeric; selected_count integer; exception public.hr_holidays; day_rows jsonb:='[]'; total_hours numeric:=0;
 all_names constant text[]:=ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday']; first_calendar uuid; first_schedule uuid; first_type uuid; mixed boolean:=false;
BEGIN
 SELECT * INTO person FROM public.hr_employees WHERE id=target_employee_id;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT public.p6one_authorize(person.organization_id,'resources','READ') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 IF target_start_date IS NULL OR target_end_date IS NULL OR target_end_date<target_start_date OR target_end_date-target_start_date>3660 OR target_start_period NOT IN('full_day','morning','afternoon') OR target_end_period NOT IN('full_day','morning','afternoon') OR (target_start_date=target_end_date AND target_start_period='afternoon' AND target_end_period='morning') THEN RAISE EXCEPTION 'RH_ABSENCE_PERIOD_INVALID'; END IF;
 WITH candidates AS(
  SELECT c.*,CASE WHEN c.site_id=person.site_id THEN 1 WHEN c.site_id IS NULL AND upper(c.country_code)=upper(coalesce((SELECT s.country_code FROM public.hr_sites s WHERE s.id=person.site_id AND s.organization_id=person.organization_id),person.country_code)) THEN 2 WHEN c.is_default THEN 3 ELSE 4 END priority
  FROM public.hr_holiday_calendars c WHERE c.organization_id=person.organization_id AND c.is_active
 ), ranked AS(SELECT id,dense_rank() OVER(ORDER BY priority,is_default DESC,created_at ASC NULLS LAST) rank FROM candidates WHERE priority<4)
 SELECT count(*),(array_agg(id))[1] INTO calendar_candidates,calendar FROM ranked WHERE rank=1;
 IF calendar_candidates<>1 THEN RAISE EXCEPTION 'RH_ABSENCE_CALENDAR_MISSING_OR_AMBIGUOUS'; END IF;
 calendar_days:=target_end_date-target_start_date+1;working_days:=0;holiday_days:=0;non_working_days:=0;requested_amount:=0;
 FOR day_date IN SELECT generate_series(target_start_date,target_end_date,interval '1 day')::date LOOP
  IF (person.arrival_date IS NOT NULL AND day_date<person.arrival_date) OR (person.departure_date IS NOT NULL AND day_date>person.departure_date) THEN RAISE EXCEPTION 'RH_ABSENCE_OUTSIDE_RESOURCE_PERIOD'; END IF;
  SELECT count(*) INTO selected_count FROM public.hr_employee_contracts c WHERE c.employee_id=person.id AND c.organization_id=person.organization_id AND c.start_date<=day_date AND (c.end_date IS NULL OR c.end_date>=day_date) AND c.status IN('active','signed','current','confirmed') AND c.is_primary;
  IF selected_count=0 THEN SELECT count(*) INTO selected_count FROM public.hr_employee_contracts c WHERE c.employee_id=person.id AND c.organization_id=person.organization_id AND c.start_date<=day_date AND (c.end_date IS NULL OR c.end_date>=day_date) AND c.status IN('active','signed','current','confirmed'); END IF;
  IF selected_count<>1 THEN RAISE EXCEPTION 'RH_ABSENCE_CONTRACT_MISSING_OR_AMBIGUOUS'; END IF;
  SELECT * INTO contract FROM public.hr_employee_contracts c WHERE c.employee_id=person.id AND c.organization_id=person.organization_id AND c.start_date<=day_date AND (c.end_date IS NULL OR c.end_date>=day_date) AND c.status IN('active','signed','current','confirmed') ORDER BY c.is_primary DESC NULLS LAST LIMIT 1;
  day_name:=all_names[extract(dow FROM day_date)::integer+1];pattern:=NULL;morning:=NULL;afternoon:=NULL;nominal:=NULL;
  IF jsonb_typeof(contract.weekly_work_pattern->'days')='object' THEN pattern:=contract.weekly_work_pattern->'days'; ELSIF jsonb_typeof(contract.weekly_pattern->'days')='object' THEN pattern:=contract.weekly_pattern->'days'; END IF;
  IF pattern IS NOT NULL THEN
   IF NOT pattern ?& all_names THEN RAISE EXCEPTION 'RH_ABSENCE_PATTERN_INCOMPLETE'; END IF;
   day_pattern:=pattern->day_name;morning:=(day_pattern->>'morningHours')::numeric;afternoon:=(day_pattern->>'afternoonHours')::numeric;
   IF morning IS NULL OR afternoon IS NULL OR morning<0 OR afternoon<0 OR morning+afternoon>24 OR morning::text IN('NaN','Infinity','-Infinity') OR afternoon::text IN('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'RH_ABSENCE_PATTERN_INVALID'; END IF;
   nominal:=morning+afternoon;
  ELSE
   SELECT to_jsonb(s) INTO schedule FROM public.hr_work_schedules s WHERE s.id=contract.work_schedule_id AND s.organization_id=person.organization_id;
   nominal:=(schedule->>(day_name||'_hours'))::numeric;
   IF nominal IS NULL OR nominal<0 OR nominal>24 OR nominal::text IN('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'RH_ABSENCE_PATTERN_MISSING'; END IF;
  END IF;
  SELECT count(*) INTO selected_count FROM public.hr_holidays h WHERE h.calendar_id=calendar AND h.organization_id=person.organization_id AND h.holiday_date=day_date;
  IF selected_count>1 THEN RAISE EXCEPTION 'RH_ABSENCE_CALENDAR_EXCEPTION_AMBIGUOUS'; END IF;
  exception:=NULL;SELECT * INTO exception FROM public.hr_holidays h WHERE h.calendar_id=calendar AND h.organization_id=person.organization_id AND h.holiday_date=day_date;
  hours:=CASE WHEN exception.id IS NULL THEN nominal WHEN NOT exception.is_working_day THEN 0 ELSE coalesce(exception.hours_override,nominal) END;
  IF hours IS NULL OR hours<0 OR hours>24 OR hours::text IN('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'RH_ABSENCE_CALENDAR_EXCEPTION_INVALID'; END IF;
  IF hours=0 THEN
   IF exception.id IS NOT NULL AND NOT exception.is_working_day AND nominal>0 THEN holiday_days:=holiday_days+1;ELSE non_working_days:=non_working_days+1;END IF;absent_hours:=0;fraction:=0;
  ELSE
   IF (day_date=target_start_date AND target_start_period='afternoon') OR (day_date=target_end_date AND target_end_period='morning') OR (target_start_date=target_end_date AND target_start_period='morning' AND target_end_period='morning') OR (target_start_date=target_end_date AND target_start_period='afternoon' AND target_end_period='afternoon') THEN
    IF morning IS NULL OR afternoon IS NULL OR hours<>nominal THEN RAISE EXCEPTION 'RH_ABSENCE_HALF_DAY_DISTRIBUTION_REQUIRED'; END IF;
    absent_hours:=CASE WHEN day_date=target_start_date AND target_start_period='afternoon' THEN afternoon ELSE morning END;
   ELSE absent_hours:=hours; END IF;
   fraction:=absent_hours/hours;working_days:=working_days+fraction;
  END IF;
  total_hours:=total_hours+absent_hours;
  day_rows:=day_rows||jsonb_build_array(jsonb_build_object('date',day_date,'contract_id',contract.id,'calendar_id',calendar,'hours',absent_hours,'scheduled_hours',hours,'amount',fraction));
  IF first_calendar IS NULL THEN first_calendar:=calendar;first_schedule:=contract.work_schedule_id;first_type:=contract.contract_type_id;ELSIF first_schedule IS DISTINCT FROM contract.work_schedule_id OR first_type IS DISTINCT FROM contract.contract_type_id THEN mixed:=true;END IF;
 END LOOP;
 requested_amount:=working_days;holiday_calendar_id:=calendar;work_schedule_id:=CASE WHEN NOT mixed THEN first_schedule END;contract_type_id:=CASE WHEN NOT mixed THEN first_type END;
 calculation_details:=jsonb_build_object('method','canonical_dated_contract_calendar','unit','day','hours',total_hours,'days',day_rows,'mixed_contract_references',mixed);
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.calculate_hr_absence_amount(uuid,date,date,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.calculate_hr_absence_amount(uuid,date,date,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_hr_absence_calculation() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE calculation record; unit text;
BEGIN
 IF TG_OP='UPDATE' AND ROW(NEW.employee_id,NEW.absence_type_id,NEW.start_date,NEW.end_date,NEW.start_period,NEW.end_period) IS NOT DISTINCT FROM ROW(OLD.employee_id,OLD.absence_type_id,OLD.start_date,OLD.end_date,OLD.start_period,OLD.end_period) THEN
  NEW.calendar_days:=OLD.calendar_days;NEW.working_days:=OLD.working_days;NEW.holiday_days:=OLD.holiday_days;NEW.non_working_days:=OLD.non_working_days;NEW.requested_amount:=OLD.requested_amount;NEW.holiday_calendar_id:=OLD.holiday_calendar_id;NEW.work_schedule_id:=OLD.work_schedule_id;NEW.contract_type_id:=OLD.contract_type_id;NEW.calculation_details:=OLD.calculation_details;RETURN NEW;
 END IF;
 SELECT * INTO calculation FROM public.calculate_hr_absence_amount(NEW.employee_id,NEW.start_date,NEW.end_date,NEW.start_period,NEW.end_period);
 SELECT t.unit INTO unit FROM public.hr_absence_types t WHERE t.id=NEW.absence_type_id AND t.organization_id=NEW.organization_id AND t.is_active;
 IF unit NOT IN('day','hour') OR unit IS NULL THEN RAISE EXCEPTION 'RH_ABSENCE_UNIT_UNAVAILABLE'; END IF;
 NEW.calendar_days:=calculation.calendar_days;NEW.working_days:=calculation.working_days;NEW.holiday_days:=calculation.holiday_days;NEW.non_working_days:=calculation.non_working_days;
 NEW.requested_amount:=CASE WHEN unit='hour' THEN (calculation.calculation_details->>'hours')::numeric ELSE calculation.requested_amount END;
 NEW.holiday_calendar_id:=calculation.holiday_calendar_id;NEW.work_schedule_id:=calculation.work_schedule_id;NEW.contract_type_id:=calculation.contract_type_id;NEW.calculation_details:=calculation.calculation_details||jsonb_build_object('unit',unit);RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS hr_absence_requests_set_calculation ON public.hr_absence_requests;
CREATE TRIGGER hr_absence_requests_set_calculation BEFORE INSERT OR UPDATE ON public.hr_absence_requests FOR EACH ROW EXECUTE FUNCTION public.set_hr_absence_calculation();

CREATE OR REPLACE FUNCTION public.p6one_hr_absence_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE subject_user uuid; kind public.hr_absence_types; actor_employee uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(NEW.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_WRITE_DENIED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||NEW.employee_id::text||'absence',0));
 SELECT user_id INTO subject_user FROM public.hr_employees WHERE id=NEW.employee_id AND organization_id=NEW.organization_id;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 SELECT * INTO kind FROM public.hr_absence_types WHERE id=NEW.absence_type_id AND organization_id=NEW.organization_id AND is_active;
 IF NOT FOUND OR NEW.manager_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.manager_employee_id AND organization_id=NEW.organization_id) OR NEW.balance_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_absence_balances WHERE id=NEW.balance_id AND organization_id=NEW.organization_id AND employee_id=NEW.employee_id AND absence_type_id=NEW.absence_type_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status NOT IN('draft','submitted') THEN RAISE EXCEPTION 'RH_ABSENCE_INITIAL_STATE_REQUIRED'; END IF;
  NEW.created_by:=auth.uid();NEW.created_at:=clock_timestamp();NEW.manager_reviewed_at:=NULL;NEW.manager_reviewed_by:=NULL;NEW.hr_reviewed_at:=NULL;NEW.hr_reviewed_by:=NULL;NEW.approved_at:=NULL;NEW.rejected_at:=NULL;NEW.cancelled_at:=NULL;NEW.is_archived:=false;NEW.archived_at:=NULL;NEW.archived_by:=NULL;
  NEW.submitted_at:=CASE WHEN NEW.status='submitted' THEN clock_timestamp() END;
 ELSE
  IF NEW.id<>OLD.id OR NEW.employee_id<>OLD.employee_id OR NEW.organization_id<>OLD.organization_id OR NEW.created_at<>OLD.created_at OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'RH_ABSENCE_IDENTITY_IMMUTABLE'; END IF;
  IF ROW(NEW.submitted_at,NEW.manager_reviewed_at,NEW.manager_reviewed_by,NEW.hr_reviewed_at,NEW.hr_reviewed_by,NEW.approved_at,NEW.rejected_at,NEW.cancelled_at,NEW.archived_at,NEW.archived_by) IS DISTINCT FROM ROW(OLD.submitted_at,OLD.manager_reviewed_at,OLD.manager_reviewed_by,OLD.hr_reviewed_at,OLD.hr_reviewed_by,OLD.approved_at,OLD.rejected_at,OLD.cancelled_at,OLD.archived_at,OLD.archived_by) THEN RAISE EXCEPTION 'RH_ABSENCE_SERVER_EVIDENCE_ONLY'; END IF;
  IF OLD.status NOT IN('draft','rejected') AND (to_jsonb(NEW)-ARRAY['status','manager_comment','hr_comment','updated_by','updated_at','is_archived']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','manager_comment','hr_comment','updated_by','updated_at','is_archived']) THEN RAISE EXCEPTION 'RH_ABSENCE_SUBMITTED_IMMUTABLE'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
   IF NEW.status IN('manager_approved','approved','rejected') THEN
    IF subject_user=auth.uid() OR NOT public.p6one_authorize(NEW.organization_id,'resources',CASE WHEN NEW.status='approved' THEN 'APPROVE' ELSE 'VALIDATE' END) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_INDEPENDENT_AUTHORITY_REQUIRED'; END IF;
   END IF;
   IF NEW.status='manager_approved' THEN NEW.manager_reviewed_at:=clock_timestamp();NEW.manager_reviewed_by:=auth.uid();END IF;
   IF NEW.status='approved' THEN
    IF kind.requires_manager_approval AND OLD.manager_reviewed_at IS NULL THEN RAISE EXCEPTION 'RH_ABSENCE_MANAGER_EVIDENCE_REQUIRED'; END IF;
    NEW.hr_reviewed_at:=clock_timestamp();NEW.hr_reviewed_by:=auth.uid();NEW.approved_at:=clock_timestamp();
   END IF;
   IF NEW.status='submitted' THEN NEW.submitted_at:=clock_timestamp();END IF;
   IF NEW.status='rejected' THEN NEW.rejected_at:=clock_timestamp();END IF;
   IF NEW.status='cancelled' THEN
    IF (OLD.status='approved' OR subject_user IS DISTINCT FROM auth.uid()) AND NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_CANCEL_AUTHORITY_REQUIRED'; END IF;
    NEW.cancelled_at:=clock_timestamp();
   END IF;
   IF NEW.status='draft' THEN NEW.submitted_at:=NULL;NEW.manager_reviewed_at:=NULL;NEW.manager_reviewed_by:=NULL;NEW.hr_reviewed_at:=NULL;NEW.hr_reviewed_by:=NULL;NEW.approved_at:=NULL;NEW.rejected_at:=NULL;END IF;
  ELSIF ROW(NEW.manager_comment,NEW.hr_comment) IS DISTINCT FROM ROW(OLD.manager_comment,OLD.hr_comment) THEN RAISE EXCEPTION 'RH_ABSENCE_COMMENT_REQUIRES_DECISION'; END IF;
  IF NEW.is_archived IS DISTINCT FROM OLD.is_archived THEN
   IF NOT public.p6one_authorize(NEW.organization_id,'resources','APPROVE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_ARCHIVE_AUTHORITY_REQUIRED'; END IF;
   NEW.archived_at:=CASE WHEN NEW.is_archived THEN clock_timestamp() END;NEW.archived_by:=CASE WHEN NEW.is_archived THEN auth.uid() END;
   IF NEW.is_archived AND NEW.status IN('submitted','manager_approved','approved') AND NEW.end_date>=CURRENT_DATE THEN RAISE EXCEPTION 'RH_ABSENCE_CANCEL_BEFORE_ARCHIVE'; END IF;
  END IF;
 END IF;
 IF NEW.status='submitted' AND kind.requires_document AND nullif(btrim(NEW.document_url),'') IS NULL THEN RAISE EXCEPTION 'RH_ABSENCE_DOCUMENT_REQUIRED'; END IF;
 IF NEW.status IN('submitted','manager_approved','approved') AND NEW.requested_amount<=0 THEN RAISE EXCEPTION 'RH_ABSENCE_NO_WORKING_QUANTITY'; END IF;
 IF NOT NEW.is_archived AND NEW.status NOT IN('cancelled','rejected') AND EXISTS(SELECT 1 FROM public.hr_absence_requests r WHERE r.id<>NEW.id AND r.organization_id=NEW.organization_id AND r.employee_id=NEW.employee_id AND r.absence_type_id=NEW.absence_type_id AND r.start_date=NEW.start_date AND r.end_date=NEW.end_date AND r.start_period=NEW.start_period AND r.end_period=NEW.end_period AND NOT r.is_archived AND r.status NOT IN('cancelled','rejected')) THEN RAISE EXCEPTION 'RH_ABSENCE_DUPLICATE'; END IF;
 NEW.updated_by:=auth.uid();NEW.updated_at:=clock_timestamp();RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.validate_hr_absence_status_transition() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.status=OLD.status OR (OLD.status='draft' AND NEW.status IN('submitted','cancelled')) OR (OLD.status='submitted' AND NEW.status IN('manager_approved','approved','rejected','cancelled')) OR (OLD.status='manager_approved' AND NEW.status IN('approved','rejected','cancelled')) OR (OLD.status='rejected' AND NEW.status='draft') OR (OLD.status='approved' AND NEW.status='cancelled') THEN RETURN NEW;END IF;
 RAISE EXCEPTION 'RH_ABSENCE_TRANSITION_INVALID';
END $$;
REVOKE ALL ON FUNCTION public.validate_hr_absence_status_transition() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS zz_rh_absence_boundary ON public.hr_absence_requests;
CREATE TRIGGER zz_rh_absence_boundary BEFORE INSERT OR UPDATE ON public.hr_absence_requests FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_absence_boundary();

CREATE OR REPLACE FUNCTION public.audit_hr_absence_request_transition() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE event_action text; person uuid;
BEGIN
 IF TG_OP='INSERT' THEN event_action:=CASE WHEN NEW.status='submitted' THEN 'submitted' ELSE 'created' END;
 ELSIF NEW.is_archived IS DISTINCT FROM OLD.is_archived THEN event_action:=CASE WHEN NEW.is_archived THEN 'archive' ELSE 'restore' END;
 ELSIF NEW.status IS DISTINCT FROM OLD.status THEN event_action:=CASE NEW.status WHEN 'manager_approved' THEN 'manager_approve' WHEN 'approved' THEN 'hr_approve' WHEN 'rejected' THEN 'reject' WHEN 'cancelled' THEN 'cancel' WHEN 'draft' THEN 'created' ELSE 'submitted' END;
 ELSE event_action:='updated';END IF;
 SELECT id INTO person FROM public.hr_employees WHERE organization_id=NEW.organization_id AND user_id=auth.uid();
 INSERT INTO public.hr_absence_approvals(organization_id,request_id,action,previous_status,next_status,actor_user_id,actor_employee_id,actor_role,comment)
 VALUES(NEW.organization_id,NEW.id,event_action,CASE WHEN TG_OP='UPDATE' THEN OLD.status END,NEW.status,auth.uid(),person,'canonical_resources_authority',CASE WHEN NEW.status='manager_approved' THEN NEW.manager_comment WHEN NEW.status IN('approved','rejected') THEN NEW.hr_comment END);
 RETURN NEW;
END $$;
ALTER FUNCTION public.audit_hr_absence_request_transition() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.audit_hr_absence_request_transition(),public.p6one_hr_absence_boundary(),public.set_hr_absence_calculation() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS hr_absence_requests_audit_transition ON public.hr_absence_requests;
CREATE TRIGGER hr_absence_requests_audit_transition AFTER INSERT OR UPDATE ON public.hr_absence_requests FOR EACH ROW EXECUTE FUNCTION public.audit_hr_absence_request_transition();

CREATE OR REPLACE FUNCTION public.sync_hr_absence_request_balance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE balance uuid;
BEGIN
 balance:=CASE WHEN TG_OP='DELETE' THEN OLD.balance_id ELSE NEW.balance_id END;
 IF balance IS NOT NULL THEN
  UPDATE public.hr_absence_balances b SET consumed_amount=(SELECT coalesce(sum(r.requested_amount),0) FROM public.hr_absence_requests r WHERE r.balance_id=b.id AND r.organization_id=b.organization_id AND r.status='approved' AND NOT r.is_archived),pending_amount=(SELECT coalesce(sum(r.requested_amount),0) FROM public.hr_absence_requests r WHERE r.balance_id=b.id AND r.organization_id=b.organization_id AND r.status IN('submitted','manager_approved') AND NOT r.is_archived),calculated_at=clock_timestamp(),updated_at=clock_timestamp() WHERE b.id=balance AND b.organization_id=coalesce(NEW.organization_id,OLD.organization_id);
 END IF;RETURN coalesce(NEW,OLD);
END $$;
ALTER FUNCTION public.sync_hr_absence_request_balance() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.sync_hr_absence_request_balance() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.p6one_hr_save_absence(p_organization_id uuid,p_id uuid,p_expected_updated_at timestamptz,p_values jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE existing public.hr_absence_requests; body public.hr_absence_requests; affected integer;
 allowed constant text[]:=ARRAY['employee_id','absence_type_id','balance_id','manager_employee_id','start_date','end_date','start_period','end_period','reason','employee_comment','document_url','document_name','status'];
BEGIN
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_WRITE_DENIED'; END IF;
 IF p_id IS NULL OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT k=ANY(allowed)) THEN RAISE EXCEPTION 'RH_ABSENCE_FIELDS_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_organization_id::text||p_id::text,0));
 SELECT * INTO existing FROM public.hr_absence_requests WHERE id=p_id AND organization_id=p_organization_id FOR UPDATE;
 IF FOUND THEN
  IF p_expected_updated_at IS NULL OR existing.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_ABSENCE_CONCURRENT_UPDATE'; END IF;
  IF existing.status NOT IN('draft','rejected') THEN RAISE EXCEPTION 'RH_ABSENCE_SUBMITTED_IMMUTABLE'; END IF;
  body:=jsonb_populate_record(existing,p_values);
  UPDATE public.hr_absence_requests SET employee_id=body.employee_id,absence_type_id=body.absence_type_id,balance_id=body.balance_id,manager_employee_id=body.manager_employee_id,start_date=body.start_date,end_date=body.end_date,start_period=body.start_period,end_period=body.end_period,reason=body.reason,employee_comment=body.employee_comment,document_url=body.document_url,document_name=body.document_name,status=body.status WHERE id=p_id AND organization_id=p_organization_id;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'RH_ABSENCE_CONCURRENT_UPDATE'; END IF;
  body:=jsonb_populate_record(NULL::public.hr_absence_requests,p_values);
  INSERT INTO public.hr_absence_requests(id,organization_id,employee_id,absence_type_id,balance_id,manager_employee_id,start_date,end_date,start_period,end_period,reason,employee_comment,document_url,document_name,status,requested_amount)
  VALUES(p_id,p_organization_id,body.employee_id,body.absence_type_id,body.balance_id,body.manager_employee_id,body.start_date,body.end_date,coalesce(body.start_period,'full_day'),coalesce(body.end_period,'full_day'),body.reason,body.employee_comment,body.document_url,body.document_name,coalesce(body.status,'draft'),0);
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_SAVE_DENIED'; END IF;RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION public.p6one_hr_decide_absence(p_id uuid,p_expected_updated_at timestamptz,p_action text,p_comment text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE item public.hr_absence_requests; affected integer;
BEGIN
 SELECT * INTO item FROM public.hr_absence_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT public.p6one_authorize(item.organization_id,'resources','WRITE') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_DECISION_DENIED'; END IF;
 IF item.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'RH_ABSENCE_CONCURRENT_UPDATE'; END IF;
 IF p_action NOT IN('manager_approve','hr_approve','reject','cancel','archive','restore','reopen') THEN RAISE EXCEPTION 'RH_ABSENCE_ACTION_INVALID'; END IF;
 UPDATE public.hr_absence_requests SET status=CASE p_action WHEN 'manager_approve' THEN 'manager_approved' WHEN 'hr_approve' THEN 'approved' WHEN 'reject' THEN 'rejected' WHEN 'cancel' THEN 'cancelled' WHEN 'reopen' THEN 'draft' ELSE status END,manager_comment=CASE WHEN p_action='manager_approve' THEN p_comment ELSE manager_comment END,hr_comment=CASE WHEN p_action IN('hr_approve','reject') THEN p_comment ELSE hr_comment END,is_archived=CASE p_action WHEN 'archive' THEN true WHEN 'restore' THEN false ELSE is_archived END WHERE id=p_id;
 GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>1 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_DECISION_DENIED';END IF;RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb),public.p6one_hr_decide_absence(uuid,timestamptz,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb),public.p6one_hr_decide_absence(uuid,timestamptz,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
