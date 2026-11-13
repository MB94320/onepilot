BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Unknown site location must remain unknown. A calendar's country is explicit,
-- not a silent France fallback. Existing configured rows are not rewritten.
ALTER TABLE public.hr_sites ALTER COLUMN country_code DROP DEFAULT,ALTER COLUMN country_code DROP NOT NULL;
ALTER TABLE public.hr_holiday_calendars ALTER COLUMN country_code DROP DEFAULT;
-- Preserve the existing canonical preset seed, including all explicit weekday
-- values. Only the France calendar's automatic selection is removed. It remains
-- selectable for an explicitly French site or an explicit configuration choice.
-- The executable definition comes from this exact internal function only, never
-- from client input. Fail closed if the expected source fragment has drifted.
DO $migration$
DECLARE original text; amended text;
BEGIN
 SELECT pg_get_functiondef('public.seed_default_hr_architecture(uuid)'::regprocedure) INTO original;
 amended:=regexp_replace(original,'(''FR_DEFAULT''\s*,\s*''France - calendrier principal''\s*,\s*''FR''\s*,\s*)true','\1false');
 IF amended=original THEN
  IF original!~'''FR_DEFAULT''\s*,\s*''France - calendrier principal''\s*,\s*''FR''\s*,\s*false' THEN RAISE EXCEPTION 'RH_CALENDAR_SEED_SOURCE_REVIEW_REQUIRED'; END IF;
 ELSE EXECUTE amended;
 END IF;
END $migration$;
COMMIT;
