BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Optional dates extend the canonical checklist; no parallel plan or identity.
-- Legacy completed steps keep an unknown actual date rather than inventing one.
CREATE OR REPLACE FUNCTION public.p6one_hr_onboarding_step_dates_boundary()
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
REVOKE ALL ON FUNCTION public.p6one_hr_onboarding_step_dates_boundary() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_onboarding_step_dates_boundary ON public.hr_onboarding_plans;
CREATE TRIGGER rh_onboarding_step_dates_boundary BEFORE INSERT OR UPDATE OF checklist_items,start_date,target_end_date ON public.hr_onboarding_plans FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_onboarding_step_dates_boundary();
COMMIT;
