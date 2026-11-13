BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Retain the existing source-cost trigger. No Finance ledger or new cost master.
-- Only recorded contract/schedule/org rules can be denominators. No 35/5/218/7,
-- no charge/overhead zero substituted for an unknown, no stale derived output.
CREATE OR REPLACE FUNCTION public.calculate_hr_employee_contract_costs() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE annual_days numeric; daily_hours numeric; annual_hours numeric; charge_rate numeric;
BEGIN
 SELECT coalesce(NEW.annual_working_days,s.annual_working_days,h.default_annual_working_days),coalesce(NEW.daily_working_hours,h.default_daily_hours)
 INTO annual_days,daily_hours FROM (SELECT 1) anchor LEFT JOIN public.hr_work_schedules s ON s.id=NEW.work_schedule_id AND s.organization_id=NEW.organization_id LEFT JOIN public.hr_settings h ON h.organization_id=NEW.organization_id;
 annual_hours:=CASE WHEN annual_days>0 AND daily_hours>0 THEN annual_days*daily_hours END;
 SELECT coalesce(p.charge_rate,NEW.employer_charge_rate) INTO charge_rate FROM (SELECT 1) anchor LEFT JOIN public.hr_employer_charge_profiles p ON p.id=NEW.employer_charge_profile_id AND p.organization_id=NEW.organization_id;
 IF NEW.employer_charge_rate<0 OR NEW.external_overhead_rate<0 OR NEW.annual_gross_salary<0 OR NEW.external_daily_rate<0 OR NEW.external_hourly_rate<0 THEN RAISE EXCEPTION 'RH_COST_SOURCE_INVALID'; END IF;
 NEW.employer_charge_rate:=charge_rate;
 -- This is an explicit applicable rule, never an invented weekday conversion.
 NEW.daily_working_hours:=daily_hours;
 NEW.monthly_gross_salary:=NULL; NEW.annual_employer_cost:=NULL; NEW.monthly_employer_cost:=NULL;
 NEW.daily_cost:=NULL; NEW.hourly_cost:=NULL; NEW.gross_hourly_rate:=NULL; NEW.loaded_daily_cost:=NULL; NEW.loaded_hourly_cost:=NULL;
 IF NEW.compensation_mode='salary' THEN
  NEW.external_daily_rate:=NULL; NEW.external_hourly_rate:=NULL;
  NEW.monthly_gross_salary:=round(NEW.annual_gross_salary/12,2);
  NEW.annual_employer_cost:=round(NEW.annual_gross_salary*(1+charge_rate),2);
  NEW.monthly_employer_cost:=round(NEW.annual_employer_cost/12,2);
  IF annual_days>0 THEN NEW.daily_cost:=round(NEW.annual_employer_cost/annual_days,2); NEW.loaded_daily_cost:=NEW.daily_cost; END IF;
  IF annual_hours>0 THEN NEW.gross_hourly_rate:=round(NEW.annual_gross_salary/annual_hours,2); NEW.hourly_cost:=round(NEW.annual_employer_cost/annual_hours,2); NEW.loaded_hourly_cost:=NEW.hourly_cost; END IF;
 ELSIF NEW.compensation_mode='daily_rate' THEN
  NEW.annual_gross_salary:=NULL;
  NEW.external_hourly_rate:=CASE WHEN daily_hours>0 THEN round(NEW.external_daily_rate/daily_hours,2) END;
  NEW.gross_hourly_rate:=NEW.external_hourly_rate; NEW.hourly_cost:=NEW.external_hourly_rate; NEW.daily_cost:=NEW.external_daily_rate;
  NEW.loaded_daily_cost:=round(NEW.external_daily_rate*(1+NEW.external_overhead_rate),2);
  NEW.loaded_hourly_cost:=CASE WHEN daily_hours>0 THEN round(NEW.loaded_daily_cost/daily_hours,2) END;
 ELSIF NEW.compensation_mode='hourly_rate' THEN
  NEW.annual_gross_salary:=NULL;
  NEW.external_daily_rate:=CASE WHEN daily_hours>0 THEN round(NEW.external_hourly_rate*daily_hours,2) END;
  NEW.gross_hourly_rate:=NEW.external_hourly_rate; NEW.hourly_cost:=NEW.external_hourly_rate; NEW.daily_cost:=NEW.external_daily_rate;
  NEW.loaded_hourly_cost:=round(NEW.external_hourly_rate*(1+NEW.external_overhead_rate),2);
  NEW.loaded_daily_cost:=CASE WHEN daily_hours>0 THEN round(NEW.loaded_hourly_cost*daily_hours,2) END;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.calculate_hr_employee_contract_costs() FROM PUBLIC,anon,authenticated;
COMMIT;
