-- Optional local contract references, not a new leave/accrual engine.
-- Preserve every existing row and every existing privilege/policy.
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
ALTER TABLE public.hr_employee_contracts
 ALTER COLUMN leave_acquisition_start_month DROP DEFAULT,
 ALTER COLUMN paid_leave_annual_entitlement DROP DEFAULT,
 ALTER COLUMN rtt_annual_entitlement DROP DEFAULT,
 ALTER COLUMN leave_prorata_on_arrival DROP DEFAULT,
 ALTER COLUMN leave_prorata_on_departure DROP DEFAULT,
 ALTER COLUMN leave_carryover_allowed DROP DEFAULT,
 ALTER COLUMN rtt_employer_annual_entitlement DROP DEFAULT,
 ALTER COLUMN rtt_employee_annual_entitlement DROP DEFAULT,
 ALTER COLUMN paid_leave_annual_days DROP DEFAULT,
 ALTER COLUMN rtt_employee_annual_days DROP DEFAULT,
 ALTER COLUMN rtt_employer_annual_days DROP DEFAULT,
 ALTER COLUMN leave_acquisition_start_day DROP DEFAULT,
 ALTER COLUMN leave_acquisition_end_month DROP DEFAULT,
 ALTER COLUMN leave_acquisition_end_day DROP DEFAULT,
 ALTER COLUMN leave_prorate_on_entry DROP DEFAULT,
 ALTER COLUMN leave_prorate_on_exit DROP DEFAULT,
 ALTER COLUMN leave_carryover_max_days DROP DEFAULT;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.hr_employee_contracts'::regclass AND conname='p6one_hr_contract_leave_reference_values_ck') THEN
  ALTER TABLE public.hr_employee_contracts ADD CONSTRAINT p6one_hr_contract_leave_reference_values_ck CHECK (
   (leave_acquisition_start_month IS NULL OR leave_acquisition_start_month BETWEEN 1 AND 12)
   AND (paid_leave_annual_entitlement IS NULL OR paid_leave_annual_entitlement>=0 AND paid_leave_annual_entitlement::text NOT IN('NaN','Infinity','-Infinity'))
   AND (rtt_annual_entitlement IS NULL OR rtt_annual_entitlement>=0 AND rtt_annual_entitlement::text NOT IN('NaN','Infinity','-Infinity'))
   AND (rtt_employer_annual_entitlement IS NULL OR rtt_employer_annual_entitlement>=0 AND rtt_employer_annual_entitlement::text NOT IN('NaN','Infinity','-Infinity'))
   AND (rtt_employee_annual_entitlement IS NULL OR rtt_employee_annual_entitlement>=0 AND rtt_employee_annual_entitlement::text NOT IN('NaN','Infinity','-Infinity'))
   AND (maximum_leave_carryover IS NULL OR maximum_leave_carryover>=0 AND maximum_leave_carryover::text NOT IN('NaN','Infinity','-Infinity'))
  );
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
