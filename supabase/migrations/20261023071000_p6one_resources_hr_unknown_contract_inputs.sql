BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
ALTER TABLE public.hr_employee_contracts ALTER COLUMN employer_charge_rate DROP DEFAULT, ALTER COLUMN employer_charge_rate DROP NOT NULL, ALTER COLUMN external_overhead_rate DROP DEFAULT, ALTER COLUMN external_overhead_rate DROP NOT NULL;
DO $$ DECLARE signature regprocedure; definition text; BEGIN
 SELECT p.oid::regprocedure INTO STRICT signature FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='create_hr_employee_with_contract';
 definition:=pg_get_functiondef(signature);
 definition:=replace(definition,'contract_employer_charge_rate numeric DEFAULT 0','contract_employer_charge_rate numeric DEFAULT NULL::numeric');
 definition:=replace(definition,'contract_external_overhead_rate numeric DEFAULT 0','contract_external_overhead_rate numeric DEFAULT NULL::numeric');
 definition:=replace(definition,'coalesce(contract_employer_charge_rate, 0)','contract_employer_charge_rate');
 definition:=replace(definition,'coalesce(contract_external_overhead_rate, 0)','contract_external_overhead_rate');
 definition:=replace(definition,$needle$employee_birth_country_code text DEFAULT 'FR'::text$needle$,'employee_birth_country_code text DEFAULT NULL::text');
 definition:=replace(definition,$needle$employee_country_code text DEFAULT 'FR'::text$needle$,'employee_country_code text DEFAULT NULL::text');
 EXECUTE definition;
END $$;
-- No current/historical row is rewritten. Unknown inputs remain unknown on new saves.
NOTIFY pgrst,'reload schema';
COMMIT;
