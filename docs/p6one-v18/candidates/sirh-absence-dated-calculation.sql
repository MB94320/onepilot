-- P6ONE SIRH V11 : reprise du calcul daté historique 20261023120000.

-- Conserve les signatures, l'ACL, le déclencheur et les politiques RLS.

BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $check$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.calculate_hr_absence_amount(uuid,date,date,text,text)') AND p.prosecdef IS FALSE AND md5(replace(p.prosrc,chr(13),''))='507ef55864f95eea59cd495e4835ca94') THEN RAISE EXCEPTION 'SIRH_ABSENCE_CALCULATION_VERSION_MISMATCH'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.set_hr_absence_calculation()') AND p.prosecdef IS FALSE AND md5(replace(p.prosrc,chr(13),''))='758f6c5f2c007c793c55348b52f3f2e2') THEN RAISE EXCEPTION 'SIRH_ABSENCE_CALCULATION_VERSION_MISMATCH'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_requests'::regclass AND t.tgname='hr_absence_requests_set_calculation' AND t.tgfoid='public.set_hr_absence_calculation()'::regprocedure AND t.tgenabled='O') THEN RAISE EXCEPTION 'SIRH_ABSENCE_CALCULATION_TRIGGER_MISMATCH'; END IF;
END $check$;

CREATE OR REPLACE FUNCTION public.calculate_hr_absence_amount(target_employee_id uuid,target_start_date date,target_end_date date,target_start_period text DEFAULT 'full_day',target_end_period text DEFAULT 'full_day')
 RETURNS TABLE(calendar_days numeric,working_days numeric,holiday_days numeric,non_working_days numeric,requested_amount numeric,holiday_calendar_id uuid,work_schedule_id uuid,contract_type_id uuid,calculation_details jsonb)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE person public.hr_employees; contract public.hr_employee_contracts; calendar uuid; calendar_candidates integer; day_date date; day_name text; pattern jsonb; day_pattern jsonb; schedule jsonb;
 morning numeric; afternoon numeric; nominal numeric; hours numeric; absent_hours numeric; fraction numeric; selected_count integer; exception public.hr_holidays; day_rows jsonb:='[]'; total_hours numeric:=0;
 all_names constant text[]:=ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday']; first_calendar uuid; first_schedule uuid; first_type uuid; mixed boolean:=false;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 SELECT * INTO person FROM public.hr_employees WHERE id=target_employee_id;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT public.p6one_authorize(person.organization_id,'resources','READ') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ABSENCE_REFERENCE_DENIED'; END IF;
 IF target_start_date IS NULL OR target_end_date IS NULL OR target_end_date<target_start_date OR target_end_date-target_start_date>3660 OR target_start_period IS NULL OR target_end_period IS NULL OR target_start_period NOT IN('full_day','morning','afternoon') OR target_end_period NOT IN('full_day','morning','afternoon') OR (target_start_date=target_end_date AND target_start_period='afternoon' AND target_end_period='morning') THEN RAISE EXCEPTION 'RH_ABSENCE_PERIOD_INVALID'; END IF;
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

NOTIFY pgrst,'reload schema';

COMMIT;
