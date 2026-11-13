BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Add a restrictive module boundary to the existing row/self-service scopes.
-- No role, membership, canonical permission registry or business grant changed.
DO $$ DECLARE name text; BEGIN
 FOREACH name IN ARRAY ARRAY['hr_absence_requests','hr_absence_balances','hr_absence_types','hr_absence_entitlement_rules','hr_sites','hr_departments','hr_jobs','hr_job_families','hr_functions','hr_work_schedules','hr_holiday_calendars','hr_holidays','hr_employer_charge_profiles','hr_settings','hr_contract_types','hr_skill_catalog','hr_skill_domains','hr_skills'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',name);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon',name);
  EXECUTE format('CREATE POLICY rh_operational_read ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''READ''))',name);
  EXECUTE format('CREATE POLICY rh_operational_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',name);
  EXECUTE format('CREATE POLICY rh_operational_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE'')) WITH CHECK(public.p6one_authorize(organization_id,''resources'',''WRITE''))',name);
  EXECUTE format('CREATE POLICY rh_operational_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING(public.p6one_authorize(organization_id,''resources'',''WRITE''))',name);
 END LOOP;
END $$;
-- These are internal bootstrap/trigger helpers, not user-callable RPCs.
-- Their owner retains execution through the existing transactional commands
-- and organization trigger. No frontend invokes these functions directly.
REVOKE ALL ON FUNCTION public.seed_default_hr_architecture(uuid),public.seed_default_hr_charge_profiles(uuid),public.generate_hr_employee_number(uuid),public.initialize_hr_after_organization_insert(),public.set_hr_employee_number() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
