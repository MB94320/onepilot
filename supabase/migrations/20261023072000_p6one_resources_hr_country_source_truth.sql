BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
ALTER TABLE public.hr_employees ALTER COLUMN country_code DROP DEFAULT,ALTER COLUMN birth_country_code DROP DEFAULT,ALTER COLUMN country_code DROP NOT NULL,ALTER COLUMN birth_country_code DROP NOT NULL,ALTER COLUMN experience_years DROP DEFAULT,ALTER COLUMN experience_years DROP NOT NULL;
DO $$ DECLARE signature regprocedure; definition text; BEGIN
 SELECT p.oid::regprocedure INTO STRICT signature FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='create_hr_employee_with_contract';
 definition:=pg_get_functiondef(signature);
 definition:=regexp_replace(definition,$pattern$coalesce\(\s*nullif\(trim\(employee_birth_country_code\), ''\),\s*'FR'\s*\)$pattern$,$replacement$nullif(trim(employee_birth_country_code), '')$replacement$,'g');
 definition:=regexp_replace(definition,$pattern$coalesce\(\s*nullif\(trim\(employee_country_code\), ''\),\s*'FR'\s*\)$pattern$,$replacement$nullif(trim(employee_country_code), '')$replacement$,'g');
 definition:=replace(definition,'employee_experience_years numeric DEFAULT 0','employee_experience_years numeric DEFAULT NULL::numeric');
 definition:=replace(definition,'coalesce(employee_experience_years, 0)','employee_experience_years');
 EXECUTE definition;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
