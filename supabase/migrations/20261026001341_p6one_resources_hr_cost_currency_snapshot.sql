BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Extend canonical dated contracts and Time. No new cost/Finance master,
-- no default EUR, no backfill or reinterpretation of approved historical Time.
ALTER TABLE public.hr_employee_contracts ADD COLUMN cost_currency text
 CHECK(cost_currency IS NULL OR cost_currency ~ '^[A-Z]{3}$');
ALTER TABLE public.hr_time_activity_entries
 ADD COLUMN cost_currency text CHECK(cost_currency IS NULL OR cost_currency ~ '^[A-Z]{3}$'),
 ADD COLUMN purchase_currency text CHECK(purchase_currency IS NULL OR purchase_currency ~ '^[A-Z]{3}$'),
 ADD COLUMN expense_currency text CHECK(expense_currency IS NULL OR expense_currency ~ '^[A-Z]{3}$'),
 ADD COLUMN cost_contract_id uuid REFERENCES public.hr_employee_contracts(id),
 ADD COLUMN cost_reference_recorded_at timestamptz;
COMMENT ON COLUMN public.hr_employee_contracts.cost_currency IS 'Explicit currency of this dated contract cost source; NULL means unknown. No organizational/country default.';
COMMENT ON COLUMN public.hr_time_activity_entries.cost_currency IS 'Server snapshot of the applicable contract currency. It is not the currency of purchases/expenses and never an FX conversion.';

-- Keep existing transaction/CAS/permission paths. New source metadata is not
-- accepted from the Time client. Only purchase/expense currency is editable.
DO $patch$
DECLARE original text; patched text;
BEGIN
 original:=replace(pg_get_functiondef('public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb)'::regprocedure),chr(13),'');
 patched:=replace(original,'''weekly_pattern'',''weekly_work_pattern''','''cost_currency'',''weekly_pattern'',''weekly_work_pattern''');
 IF patched=original THEN RAISE EXCEPTION 'RH_COST_CURRENCY_PATCH_DRIFT'; END IF;
 EXECUTE patched;
 original:=replace(pg_get_functiondef('public.p6one_hr_save_time_entries(uuid,jsonb)'::regprocedure),chr(13),'');
 patched:=replace(original,'''purchase_cost'',''expense_cost''','''purchase_cost'',''expense_cost'',''purchase_currency'',''expense_currency''');
 IF patched=original THEN RAISE EXCEPTION 'RH_TIME_CURRENCY_PATCH_DRIFT'; END IF;
 EXECUTE patched;
END $patch$;

DO $patch$
DECLARE original text; patched text; block text;
BEGIN
 original:=replace(pg_get_functiondef('public.p6one_hr_canonical_time_boundary()'::regprocedure),chr(13),'');
 patched:=replace(original,'day_total numeric;','day_total numeric; cost_reference public.hr_employee_contracts%ROWTYPE; contract_count integer; primary_count integer;');
 block:=$body$
 -- Source-only metadata: the client cannot assert a rate, contract or currency.
 -- A draft is refreshed from its own activity date; approval freezes this
 -- snapshot through the existing immutable-approved-Time boundary and audit.
 IF TG_OP='INSERT' OR OLD.validation_manager_status IS DISTINCT FROM 'approved' THEN
  SELECT count(*),count(*) FILTER(WHERE is_primary) INTO contract_count,primary_count
  FROM public.hr_employee_contracts c WHERE c.organization_id=NEW.organization_id AND c.employee_id=NEW.employee_id
   AND c.status IN('active','signed','current','confirmed') AND c.start_date<=NEW.activity_date AND (c.end_date IS NULL OR c.end_date>=NEW.activity_date);
  cost_reference:=NULL;
  IF primary_count=1 OR (primary_count=0 AND contract_count=1) THEN
   SELECT * INTO cost_reference FROM public.hr_employee_contracts c WHERE c.organization_id=NEW.organization_id AND c.employee_id=NEW.employee_id
    AND c.status IN('active','signed','current','confirmed') AND c.start_date<=NEW.activity_date AND (c.end_date IS NULL OR c.end_date>=NEW.activity_date)
    AND (primary_count=0 OR c.is_primary);
  END IF;
  NEW.cost_contract_id:=cost_reference.id;
  NEW.cost_currency:=cost_reference.cost_currency;
  NEW.loaded_hourly_rate:=cost_reference.loaded_hourly_cost;
  NEW.cost_reference_recorded_at:=clock_timestamp();
  NEW.avv_cost:=CASE WHEN NEW.avv_hours=0 THEN 0 ELSE NEW.avv_hours*NEW.loaded_hourly_rate END;
  NEW.management_cost:=CASE WHEN NEW.management_hours=0 THEN 0 ELSE NEW.management_hours*NEW.loaded_hourly_rate END;
  NEW.production_cost:=CASE WHEN NEW.production_hours=0 THEN 0 ELSE NEW.production_hours*NEW.loaded_hourly_rate END;
  NEW.rework_cost:=CASE WHEN NEW.rework_hours=0 THEN 0 ELSE NEW.rework_hours*NEW.loaded_hourly_rate END;
  NEW.training_cost:=CASE WHEN NEW.training_hours=0 THEN 0 ELSE NEW.training_hours*NEW.loaded_hourly_rate END;
  NEW.intercontract_cost:=CASE WHEN NEW.intercontract_hours=0 THEN 0 ELSE NEW.intercontract_hours*NEW.loaded_hourly_rate END;
  -- The legacy scalar has meaning only in the contract currency and when
  -- every non-zero monetary component has that SAME explicit currency.
  NEW.total_cost:=CASE WHEN NEW.cost_currency IS NOT NULL AND (NEW.total_hours=0 OR NEW.loaded_hourly_rate IS NOT NULL)
   AND (NEW.purchase_cost=0 OR NEW.purchase_currency=NEW.cost_currency)
   AND (NEW.expense_cost=0 OR NEW.expense_currency=NEW.cost_currency)
   THEN CASE WHEN NEW.total_hours=0 THEN 0 ELSE NEW.total_hours*NEW.loaded_hourly_rate END+NEW.purchase_cost+NEW.expense_cost END;
 END IF;
$body$;
 patched:=replace(patched,' NEW.duration_hours:=NEW.total_hours;',block||E'\n NEW.duration_hours:=NEW.total_hours;');
 IF patched=original OR position('NEW.cost_contract_id:=cost_reference.id' IN patched)=0 OR position('cost_reference public.hr_employee_contracts%ROWTYPE' IN patched)=0 THEN RAISE EXCEPTION 'RH_TIME_COST_REFERENCE_PATCH_DRIFT'; END IF;
 EXECUTE patched;
END $patch$;
-- All rows still use existing RLS, WRITE/VALIDATE guards, audit and immutability.
-- No new role/grant/policy or public EXECUTE is introduced.
NOTIFY pgrst,'reload schema';
COMMIT;
