-- Explicitly targeted installation. No grants, roles, RLS or business data DML.
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.p6one_hr_validate_fte_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public
AS $$
DECLARE field text; pattern jsonb; reference jsonb; old_reference jsonb; schedule public.hr_work_schedules%ROWTYPE; expected jsonb;
BEGIN
 IF TG_TABLE_SCHEMA<>'public' OR TG_TABLE_NAME<>'hr_employee_contracts' OR TG_OP NOT IN('INSERT','UPDATE') THEN RAISE EXCEPTION 'RH_FTE_TRIGGER_CONTEXT_INVALID'; END IF;
 FOREACH field IN ARRAY ARRAY['weekly_work_pattern','weekly_pattern'] LOOP
  pattern:=to_jsonb(NEW)->field;
  IF jsonb_typeof(pattern) IS DISTINCT FROM 'object' THEN CONTINUE; END IF;
  reference:=pattern->'fullTimeReference';
  IF reference IS NULL OR reference='null'::jsonb THEN CONTINUE; END IF;
  IF jsonb_typeof(reference) IS DISTINCT FROM 'object' OR NEW.work_schedule_id IS NULL OR reference->>'sourceScheduleId' IS DISTINCT FROM NEW.work_schedule_id::text
  THEN RAISE EXCEPTION 'RH_FTE_CONTRACT_REFERENCE_MISMATCH'; END IF;
  -- An unchanged dated snapshot survives later edits to the reference catalogue.
  IF TG_OP='UPDATE' AND NEW.work_schedule_id IS NOT DISTINCT FROM OLD.work_schedule_id AND NEW.organization_id=OLD.organization_id THEN
   old_reference:=(to_jsonb(OLD)->field)->'fullTimeReference';
   IF reference=old_reference THEN CONTINUE; END IF;
  END IF;
  SELECT * INTO schedule FROM public.hr_work_schedules WHERE id=NEW.work_schedule_id AND organization_id=NEW.organization_id;
  IF NOT FOUND OR schedule.schedule_type IS NULL OR schedule.schedule_type NOT IN('weekly_hours','custom') THEN RAISE EXCEPTION 'RH_FTE_REFERENCE_UNAVAILABLE'; END IF;
  expected:=jsonb_build_object('sourceScheduleId',schedule.id::text,'dailyHours',jsonb_build_object(
   'monday',schedule.monday_hours,'tuesday',schedule.tuesday_hours,'wednesday',schedule.wednesday_hours,'thursday',schedule.thursday_hours,'friday',schedule.friday_hours,'saturday',schedule.saturday_hours,'sunday',schedule.sunday_hours));
  IF reference IS DISTINCT FROM expected OR EXISTS(SELECT 1 FROM jsonb_each(expected->'dailyHours') day WHERE jsonb_typeof(day.value) IS DISTINCT FROM 'number')
   OR (SELECT min((day.value#>>'{}')::numeric)<0 OR max((day.value#>>'{}')::numeric)>24 OR sum((day.value#>>'{}')::numeric)<=0 FROM jsonb_each(expected->'dailyHours') day)
  THEN RAISE EXCEPTION 'RH_FTE_REFERENCE_SNAPSHOT_INVALID'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_validate_fte_reference() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_contract_fte_reference ON public.hr_employee_contracts;
CREATE TRIGGER rh_contract_fte_reference BEFORE INSERT OR UPDATE ON public.hr_employee_contracts FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_validate_fte_reference();
