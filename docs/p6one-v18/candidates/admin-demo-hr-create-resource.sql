-- Add the extended HR form contract without replacing the existing RPC or its grants.
BEGIN;
SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='3s';
DO $baseline$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('public.create_hr_employee_with_contract(uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text)')
  AND md5(prosrc)='af1c0747bf6ce6b46dbb0d858b176414' AND prosecdef)
 OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=to_regprocedure('public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb)')
  AND md5(prosrc)='f235a1697bd4c785e71f109a4eff3415' AND NOT prosecdef)
 OR to_regprocedure('extensions.digest(text,text)') IS NULL
 OR (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace
  AND proname='create_hr_employee_with_contract')<>1
 THEN RAISE EXCEPTION 'RH_CREATE_CONTRACT_DRIFT'; END IF;
END
$baseline$;

-- Same idempotence ledger as the canonical create transaction. Retained after rollback.
CREATE TABLE IF NOT EXISTS public.hr_resource_commands(
 request_id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations(id),
 actor_id uuid NOT NULL REFERENCES auth.users(id),fingerprint text NOT NULL,
 employee_id uuid NOT NULL REFERENCES public.hr_employees(id),contract_id uuid REFERENCES public.hr_employee_contracts(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.hr_resource_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hr_resource_commands FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.create_hr_employee_with_contract(
 resource_payload jsonb,
 target_organization_id uuid,
 employee_first_name text,
 employee_last_name text,
 employee_title text DEFAULT NULL::text,
 employee_preferred_name text DEFAULT NULL::text,
 employee_birth_date date DEFAULT NULL::date,
 employee_birth_city text DEFAULT NULL::text,
 employee_birth_country_code text DEFAULT 'FR'::text,
 employee_professional_email text DEFAULT NULL::text,
 employee_personal_email text DEFAULT NULL::text,
 employee_professional_phone text DEFAULT NULL::text,
 employee_personal_phone text DEFAULT NULL::text,
 employee_address_line_1 text DEFAULT NULL::text,
 employee_address_line_2 text DEFAULT NULL::text,
 employee_postal_code text DEFAULT NULL::text,
 employee_city text DEFAULT NULL::text,
 employee_region text DEFAULT NULL::text,
 employee_country_code text DEFAULT 'FR'::text,
 employee_site_id uuid DEFAULT NULL::uuid,
 employee_department_id uuid DEFAULT NULL::uuid,
 employee_job_id uuid DEFAULT NULL::uuid,
 employee_function_id uuid DEFAULT NULL::uuid,
 employee_manager_id uuid DEFAULT NULL::uuid,
 employee_arrival_date date DEFAULT NULL::date,
 employee_experience_years numeric DEFAULT 0,
 employee_employment_status text DEFAULT 'active'::text,
 employee_comments text DEFAULT NULL::text,
 contract_type_id_value uuid DEFAULT NULL::uuid,
 work_schedule_id_value uuid DEFAULT NULL::uuid,
 contract_start_date date DEFAULT NULL::date,
 contract_end_date date DEFAULT NULL::date,
 contract_employment_status text DEFAULT 'non_cadre'::text,
 contract_working_time_type text DEFAULT 'full_time'::text,
 contract_activity_rate numeric DEFAULT 1,
 contract_weekly_hours numeric DEFAULT NULL::numeric,
 contract_annual_working_days integer DEFAULT NULL::integer,
 contract_daily_working_hours numeric DEFAULT NULL::numeric,
 contract_compensation_mode text DEFAULT 'salary'::text,
 contract_annual_gross_salary numeric DEFAULT NULL::numeric,
 contract_employer_charge_profile_id uuid DEFAULT NULL::uuid,
 contract_employer_charge_rate numeric DEFAULT 0,
 contract_external_daily_rate numeric DEFAULT NULL::numeric,
 contract_external_hourly_rate numeric DEFAULT NULL::numeric,
 contract_external_overhead_rate numeric DEFAULT 0,
 contract_probation_start_date date DEFAULT NULL::date,
 contract_probation_end_date date DEFAULT NULL::date,
 contract_probation_duration_months numeric DEFAULT NULL::numeric,
 contract_probation_renewable boolean DEFAULT false,
 contract_notice_duration_months numeric DEFAULT NULL::numeric,
 contract_status text DEFAULT 'active'::text,
 contract_comments text DEFAULT NULL::text
)
RETURNS TABLE(employee_id uuid,employee_number text,contract_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $create$
DECLARE
 v_actor uuid:=auth.uid();
 v_request uuid;
 v_fingerprint text;
 v_previous public.hr_resource_commands%ROWTYPE;
 v_created record;
 v_employee_patch jsonb;
 v_contract_patch jsonb;
BEGIN
 IF v_actor IS NULL OR target_organization_id IS NULL
 OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
 OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 OR public.p6one_authorize(target_organization_id,'resources','WRITE') IS NOT TRUE
 OR public.has_organization_role(target_organization_id,ARRAY['owner','admin','super_admin','rh','hr','direction']) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_WRITE_DENIED' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(resource_payload) IS DISTINCT FROM 'object'
 OR resource_payload-ARRAY['request_id','employee','contract']<>'{}'::jsonb
 OR jsonb_typeof(resource_payload->'request_id') IS DISTINCT FROM 'string'
 THEN RAISE EXCEPTION 'RH_INVALID_RESOURCE_PAYLOAD' USING ERRCODE='22023'; END IF;
 v_request:=(resource_payload->>'request_id')::uuid;
 v_employee_patch:=coalesce(resource_payload->'employee','{}'::jsonb);
 v_contract_patch:=coalesce(resource_payload->'contract','{}'::jsonb);
 -- Relation IDs and base business fields continue through the existing typed,
 -- tenant-validated arguments. Only the form's supplemental fields may be patched.
 IF jsonb_typeof(v_employee_patch) IS DISTINCT FROM 'object' OR jsonb_typeof(v_contract_patch) IS DISTINCT FROM 'object'
 OR v_employee_patch-ARRAY['site_free_text','department_free_text','job_free_text','function_free_text']<>'{}'::jsonb
 OR v_contract_patch-ARRAY['cost_currency','leave_acquisition_start_month','paid_leave_annual_entitlement',
  'rtt_annual_entitlement','rtt_employer_annual_entitlement','rtt_employee_annual_entitlement',
  'leave_prorata_on_arrival','leave_prorata_on_departure','leave_carryover_allowed','maximum_leave_carryover',
  'weekly_hours','daily_working_hours','weekly_pattern','weekly_work_pattern']<>'{}'::jsonb
 OR (v_contract_patch?'weekly_hours' AND (v_contract_patch->>'weekly_hours')::numeric IS DISTINCT FROM contract_weekly_hours)
 OR (v_contract_patch?'daily_working_hours' AND (v_contract_patch->>'daily_working_hours')::numeric IS DISTINCT FROM contract_daily_working_hours)
 OR (v_contract_patch ?& ARRAY['weekly_pattern','weekly_work_pattern']
  AND v_contract_patch->'weekly_pattern' IS DISTINCT FROM v_contract_patch->'weekly_work_pattern')
 THEN RAISE EXCEPTION 'RH_INVALID_RESOURCE_PATCH' USING ERRCODE='22023'; END IF;
 v_contract_patch:=v_contract_patch-ARRAY['weekly_hours','daily_working_hours'];
 IF EXISTS(SELECT FROM jsonb_each(v_contract_patch) field
  WHERE field.key IN('weekly_pattern','weekly_work_pattern') AND field.value<>'null'::jsonb
   AND (jsonb_typeof(field.value->'days') IS DISTINCT FROM 'object'
    OR (field.value ? 'fullTimeReference' AND NOT EXISTS(
     SELECT FROM public.hr_work_schedules schedule
     WHERE schedule.id=work_schedule_id_value AND schedule.organization_id=target_organization_id
      AND schedule.is_active AND schedule.schedule_type IN('weekly_hours','custom')
      AND field.value->'fullTimeReference'=jsonb_build_object('sourceScheduleId',schedule.id::text,
       'dailyHours',jsonb_build_object('monday',schedule.monday_hours,'tuesday',schedule.tuesday_hours,
        'wednesday',schedule.wednesday_hours,'thursday',schedule.thursday_hours,'friday',schedule.friday_hours,
        'saturday',schedule.saturday_hours,'sunday',schedule.sunday_hours))
    ))))
 THEN RAISE EXCEPTION 'RH_INVALID_WEEKLY_PATTERN' USING ERRCODE='22023'; END IF;

 v_fingerprint:=encode(extensions.digest(jsonb_build_array(
   target_organization_id,employee_first_name,employee_last_name,employee_title,employee_preferred_name,
   employee_birth_date,employee_birth_city,employee_birth_country_code,employee_professional_email,employee_personal_email,
   employee_professional_phone,employee_personal_phone,employee_address_line_1,employee_address_line_2,employee_postal_code,
   employee_city,employee_region,employee_country_code,employee_site_id,employee_department_id,
   employee_job_id,employee_function_id,employee_manager_id,employee_arrival_date,employee_experience_years,
   employee_employment_status,employee_comments,contract_type_id_value,work_schedule_id_value,contract_start_date,
   contract_end_date,contract_employment_status,contract_working_time_type,contract_activity_rate,contract_weekly_hours,
   contract_annual_working_days,contract_daily_working_hours,contract_compensation_mode,contract_annual_gross_salary,contract_employer_charge_profile_id,
   contract_employer_charge_rate,contract_external_daily_rate,contract_external_hourly_rate,contract_external_overhead_rate,contract_probation_start_date,
   contract_probation_end_date,contract_probation_duration_months,contract_probation_renewable,contract_notice_duration_months,contract_status,
   contract_comments,resource_payload-'request_id')::text,'sha256'),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(v_request::text,0));
 SELECT * INTO v_previous FROM public.hr_resource_commands AS saved WHERE saved.request_id=v_request;
 IF FOUND THEN
  IF v_previous.organization_id IS DISTINCT FROM target_organization_id
   OR v_previous.actor_id IS DISTINCT FROM v_actor OR v_previous.fingerprint IS DISTINCT FROM v_fingerprint
  THEN RAISE EXCEPTION 'RH_IDEMPOTENCY_CONFLICT' USING ERRCODE='22023'; END IF;
  RETURN QUERY SELECT e.id,e.employee_number,v_previous.contract_id FROM public.hr_employees e
   WHERE e.id=v_previous.employee_id AND e.organization_id=target_organization_id;
  RETURN;
 END IF;
 SELECT * INTO STRICT v_created FROM public.create_hr_employee_with_contract(
   target_organization_id,employee_first_name,employee_last_name,employee_title,employee_preferred_name,
   employee_birth_date,employee_birth_city,employee_birth_country_code,employee_professional_email,employee_personal_email,
   employee_professional_phone,employee_personal_phone,employee_address_line_1,employee_address_line_2,employee_postal_code,
   employee_city,employee_region,employee_country_code,employee_site_id,employee_department_id,
   employee_job_id,employee_function_id,employee_manager_id,employee_arrival_date,employee_experience_years,
   employee_employment_status,employee_comments,contract_type_id_value,work_schedule_id_value,contract_start_date,
   contract_end_date,contract_employment_status,contract_working_time_type,contract_activity_rate,contract_weekly_hours,
   contract_annual_working_days,contract_daily_working_hours,contract_compensation_mode,contract_annual_gross_salary,contract_employer_charge_profile_id,
   contract_employer_charge_rate,contract_external_daily_rate,contract_external_hourly_rate,contract_external_overhead_rate,contract_probation_start_date,
   contract_probation_end_date,contract_probation_duration_months,contract_probation_renewable,contract_notice_duration_months,contract_status,
   contract_comments
 );
 PERFORM public.p6one_hr_apply_resource_patch(v_created.employee_id,v_created.contract_id,
  v_employee_patch,v_contract_patch);
 INSERT INTO public.hr_resource_commands(request_id,organization_id,actor_id,fingerprint,employee_id,contract_id)
 VALUES(v_request,target_organization_id,v_actor,v_fingerprint,v_created.employee_id,v_created.contract_id);
 RETURN QUERY SELECT v_created.employee_id,v_created.employee_number,v_created.contract_id;
END
$create$;
REVOKE ALL ON FUNCTION public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_hr_employee_with_contract(jsonb,uuid,text,text,text,text,date,text,text,text,text,text,text,text,text,text,text,text,text,uuid,uuid,uuid,uuid,uuid,date,numeric,text,text,uuid,uuid,date,date,text,text,numeric,numeric,integer,numeric,text,numeric,uuid,numeric,numeric,numeric,numeric,date,date,numeric,boolean,numeric,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
