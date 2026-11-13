BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;

CREATE TABLE public.hr_resource_commands (
 request_id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES public.organizations(id),
 actor_id uuid NOT NULL REFERENCES auth.users(id), fingerprint text NOT NULL,
 employee_id uuid NOT NULL REFERENCES public.hr_employees(id), contract_id uuid REFERENCES public.hr_employee_contracts(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.hr_resource_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hr_resource_commands FROM PUBLIC,anon,authenticated,service_role;

-- Internal patch helper for the EXISTING transactional RPCs. Identifiers are
-- checked against fixed allowlists and quoted; data uses bound parameters.
CREATE FUNCTION public.p6one_hr_apply_resource_patch(p_employee uuid,p_contract uuid,p_employee_patch jsonb,p_contract_patch jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE
 k text; assignments text; payload jsonb; object_name text; record_id uuid; allowed text[]; affected bigint;
BEGIN
 FOR object_name,payload,record_id IN SELECT 'hr_employees',coalesce(p_employee_patch,'{}'),p_employee
  UNION ALL SELECT 'hr_employee_contracts',coalesce(p_contract_patch,'{}'),p_contract LOOP
  IF jsonb_typeof(payload)<>'object' THEN RAISE EXCEPTION 'RH_INVALID_PATCH'; END IF;
  IF object_name='hr_employees' THEN
   allowed:=ARRAY['title','first_name','last_name','preferred_name','birth_date','birth_city','birth_country_code',
    'professional_email','personal_email','professional_phone','personal_phone','address_line_1','address_line_2','postal_code','city','region','country_code','photo_url',
    'site_id','department_id','job_id','function_id','manager_employee_id','arrival_date','departure_date','experience_years','employment_status','comments',
    'site_free_text','department_free_text','job_free_text','function_free_text'];
  ELSE
   allowed:=ARRAY['contract_type_id','work_schedule_id','start_date','end_date','employment_status','working_time_type','activity_rate','weekly_hours','annual_working_days',
    'annual_gross_salary','employer_charge_rate','probation_start_date','probation_end_date','probation_duration_months','probation_renewable','probation_renewed',
    'notice_duration_months','comments','compensation_mode','employer_charge_profile_id','external_daily_rate','external_hourly_rate','external_overhead_rate','daily_working_hours',
    'leave_acquisition_start_month','paid_leave_annual_entitlement','rtt_annual_entitlement','leave_prorata_on_arrival','leave_prorata_on_departure',
    'leave_carryover_allowed','maximum_leave_carryover','rtt_employer_annual_entitlement','rtt_employee_annual_entitlement','paid_leave_annual_days','rtt_employee_annual_days',
    'rtt_employer_annual_days','leave_acquisition_start_day','leave_acquisition_end_month','leave_acquisition_end_day','leave_prorate_on_entry','leave_prorate_on_exit',
    'leave_carryover_max_days','weekly_pattern','weekly_work_pattern'];
  END IF;
  assignments:='';
  FOR k IN SELECT jsonb_object_keys(payload) LOOP
   IF NOT k=ANY(allowed) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='RH_PATCH_FIELD_NOT_EDITABLE'; END IF;
   assignments:=assignments||CASE WHEN assignments='' THEN '' ELSE ',' END||format('%I=(jsonb_populate_record(null::public.%I,$1)).%I',k,object_name,k);
  END LOOP;
  IF assignments='' THEN CONTINUE; END IF;
  IF record_id IS NULL THEN RAISE EXCEPTION 'RH_CONTRACT_REQUIRED_FOR_PATCH'; END IF;
  EXECUTE format('UPDATE public.%I SET %s,updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=$2',object_name,assignments) USING payload,record_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 THEN RAISE EXCEPTION 'RH_PATCH_RECORD_NOT_FOUND'; END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Extend the single create RPC by ONE optional structured payload. The old
-- overload is removed in the same transaction, never two competing engines.
DO $port$ DECLARE original text; patched text; signature text; arguments text; BEGIN
 SELECT p.oid::regprocedure::text,pg_get_functiondef(p.oid),
  (SELECT string_agg(quote_ident(p.proargnames[i]),',' ORDER BY i) FROM generate_subscripts(p.proargnames,1) i WHERE p.proargmodes[i]='i')
 INTO signature,original,arguments FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='create_hr_employee_with_contract';
 original:=replace(original,chr(13),'');
 IF original IS NULL OR position('resource_payload' IN original)>0 THEN RAISE EXCEPTION 'RH_CREATE_CONTRACT_DRIFT'; END IF;
 patched:=replace(original,E')\n RETURNS TABLE',E', resource_payload jsonb DEFAULT ''{}''::jsonb)\n RETURNS TABLE');
 patched:=replace(patched,E'\nbegin\n',E'\n  command_row public.hr_resource_commands%ROWTYPE; command_hash text; command_id uuid;\nbegin\n');
 patched:=replace(patched,'  if employee_first_name is null',
  '  IF resource_payload ? ''request_id'' THEN
    command_id:=(resource_payload->>''request_id'')::uuid;
    IF command_id IS NULL THEN RAISE EXCEPTION ''RH_REQUEST_ID_REQUIRED''; END IF;
    command_hash:=encode(extensions.digest(jsonb_build_array('||arguments||',resource_payload-''request_id'')::text,''sha256''),''hex'');
    PERFORM pg_advisory_xact_lock(hashtextextended(command_id::text,0));
    SELECT * INTO command_row FROM public.hr_resource_commands WHERE request_id=command_id;
    IF FOUND THEN
      IF command_row.organization_id<>target_organization_id OR command_row.actor_id<>auth.uid() OR command_row.fingerprint<>command_hash THEN RAISE EXCEPTION ''RH_IDEMPOTENCY_CONFLICT''; END IF;
      RETURN QUERY SELECT command_row.employee_id,e.employee_number,command_row.contract_id FROM public.hr_employees e WHERE e.id=command_row.employee_id;
      RETURN;
    END IF;
   END IF;
   if employee_first_name is null');
 patched:=replace(patched,'  return query',
  '  PERFORM public.p6one_hr_apply_resource_patch(created_employee_id,created_contract_id,resource_payload->''employee'',resource_payload->''contract'');
   IF command_id IS NOT NULL THEN INSERT INTO public.hr_resource_commands(request_id,organization_id,actor_id,fingerprint,employee_id,contract_id)
   VALUES(command_id,target_organization_id,auth.uid(),command_hash,created_employee_id,created_contract_id); END IF;
   return query');
 IF patched=original OR position('command_hash:=encode' IN patched)=0 OR position('PERFORM public.p6one_hr_apply_resource_patch' IN patched)=0 THEN RAISE EXCEPTION 'RH_CREATE_PORT_INCOMPLETE'; END IF;
 EXECUTE 'DROP FUNCTION '||signature;
 EXECUTE patched;
 SELECT p.oid::regprocedure::text INTO signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='create_hr_employee_with_contract';
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',signature);
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',signature);
END $port$;

DO $port$ DECLARE original text; patched text; BEGIN
 original:=replace(pg_get_functiondef('public.update_hr_employee_with_contract(uuid,jsonb)'::regprocedure),chr(13),'');
 patched:=replace(original,'  -- ==========================================================',
  '  -- ==========================================================');
 -- current_employee is locked by the original engine before this reference block.
 patched:=replace(patched,'  selected_site_id :=',
  '  IF changes ? ''expected_employee_updated_at'' AND current_employee.updated_at IS DISTINCT FROM (changes->>''expected_employee_updated_at'')::timestamptz THEN RAISE EXCEPTION ''RH_STALE_RESOURCE''; END IF;
   IF changes ? ''expected_contract_updated_at'' AND current_contract.updated_at IS DISTINCT FROM (changes->>''expected_contract_updated_at'')::timestamptz THEN RAISE EXCEPTION ''RH_STALE_CONTRACT''; END IF;
   selected_site_id :=');
 patched:=replace(patched,'  return query',
  '  PERFORM public.p6one_hr_apply_resource_patch(target_employee_id,current_contract.id,changes->''employee_patch'',changes->''contract_patch'');
   return query');
 IF position('RH_STALE_RESOURCE' IN patched)=0 OR position('p6one_hr_apply_resource_patch' IN patched)=0 THEN RAISE EXCEPTION 'RH_UPDATE_PORT_INCOMPLETE'; END IF;
 EXECUTE patched;
END $port$;
NOTIFY pgrst,'reload schema';
COMMIT;
