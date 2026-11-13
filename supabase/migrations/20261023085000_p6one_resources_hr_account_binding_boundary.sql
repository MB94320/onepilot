BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- user_id governs self-service row scopes: ordinary Resources WRITE is not an
-- account-link permission. The frozen Admin wrapper invokes its existing
-- p6one_admin.product_command SECURITY DEFINER owned by postgres. Preserve that
-- audited channel; no Admin code/authority/role/grant is changed here.
CREATE OR REPLACE FUNCTION public.p6one_hr_master_integrity() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_MASTER_IDENTITY_IMMUTABLE'; END IF;
 IF TG_TABLE_NAME='hr_employees' THEN
  IF (TG_OP='INSERT' AND NEW.user_id IS NOT NULL) OR (TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
   IF current_user<>'postgres' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_ACCOUNT_LINK_ADMIN_CHANNEL_REQUIRED'; END IF;
   IF NEW.user_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=NEW.organization_id AND user_id=NEW.user_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_USER_MEMBERSHIP_REQUIRED'; END IF;
  END IF;
  IF NEW.manager_employee_id IS NOT NULL THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||':hr-manager-tree',0));
  END IF;
  IF NEW.manager_employee_id=NEW.id OR EXISTS(WITH RECURSIVE managers(id) AS (SELECT NEW.manager_employee_id UNION SELECT e.manager_employee_id FROM public.hr_employees e JOIN managers m ON e.id=m.id WHERE e.organization_id=NEW.organization_id AND e.manager_employee_id IS NOT NULL) SELECT 1 FROM managers WHERE id=NEW.id) THEN RAISE EXCEPTION 'RH_MANAGER_CYCLE_DENIED'; END IF;
  IF NEW.departure_date<NEW.arrival_date THEN RAISE EXCEPTION 'RH_RESOURCE_PERIOD_INVALID'; END IF;
  IF NEW.employment_status IN('archived','departed') THEN NEW.is_active:=false; END IF;
 ELSE
  IF TG_OP='UPDATE' AND NEW.employee_id<>OLD.employee_id THEN RAISE EXCEPTION 'RH_CONTRACT_RESOURCE_IMMUTABLE'; END IF;
  IF NEW.end_date<NEW.start_date THEN RAISE EXCEPTION 'RH_CONTRACT_PERIOD_INVALID'; END IF;
  IF NEW.employer_charge_profile_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employer_charge_profiles WHERE id=NEW.employer_charge_profile_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_CHARGE_PROFILE_DENIED'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_master_integrity() FROM PUBLIC,anon,authenticated;
COMMIT;
