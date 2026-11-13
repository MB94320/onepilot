BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Tighten the existing private helper in place, not a parallel mutation path.
DO $patch$
DECLARE original text; patched text;
BEGIN
 original:=replace(pg_get_functiondef('public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb)'::regprocedure),chr(13),'');
 IF position('RH_PATCH_REFERENCE_TENANT' IN original)>0 THEN RAISE EXCEPTION 'RH_PATCH_ALREADY_VALIDATED'; END IF;
 patched:=replace(original,'affected bigint;','affected bigint; employee_org uuid; reference_org uuid; reference_table text; effective jsonb;');
 patched:=replace(patched,E'BEGIN\n FOR object_name',E'BEGIN\n SELECT organization_id INTO employee_org FROM public.hr_employees WHERE id=p_employee FOR UPDATE;\n IF employee_org IS NULL OR NOT public.p6one_authorize(employee_org,''resources'',''WRITE'') THEN RAISE EXCEPTION USING ERRCODE=''42501'',MESSAGE=''RH_WRITE_DENIED''; END IF;\n IF p_contract IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employee_contracts WHERE id=p_contract AND employee_id=p_employee AND organization_id=employee_org) THEN RAISE EXCEPTION ''RH_CONTRACT_MISMATCH''; END IF;\n FOR object_name');
 patched:=replace(patched,'''contract_type_id'',''work_schedule_id''','''status'',''contract_type_id'',''work_schedule_id''');
 patched:=replace(patched,'   assignments:=assignments||',
 '   reference_table:=CASE k WHEN ''site_id'' THEN ''hr_sites'' WHEN ''department_id'' THEN ''hr_departments'' WHEN ''job_id'' THEN ''hr_jobs'' WHEN ''function_id'' THEN ''hr_functions'' WHEN ''manager_employee_id'' THEN ''hr_employees'' WHEN ''contract_type_id'' THEN ''hr_contract_types'' WHEN ''work_schedule_id'' THEN ''hr_work_schedules'' WHEN ''employer_charge_profile_id'' THEN ''hr_employer_charge_profiles'' END;
   IF reference_table IS NOT NULL AND payload->>k IS NOT NULL THEN
    reference_org:=NULL;
    EXECUTE format(''SELECT organization_id FROM public.%I WHERE id=$1'',reference_table) INTO reference_org USING (payload->>k)::uuid;
    IF reference_org IS DISTINCT FROM employee_org THEN RAISE EXCEPTION USING ERRCODE=''42501'',MESSAGE=''RH_PATCH_REFERENCE_TENANT''; END IF;
    IF k=''manager_employee_id'' AND (payload->>k)::uuid=p_employee THEN RAISE EXCEPTION ''RH_SELF_MANAGER_DENIED''; END IF;
   END IF;
   assignments:=assignments||');
 patched:=replace(patched,'  EXECUTE format(''UPDATE public.%I SET',
 '  EXECUTE format(''SELECT to_jsonb(r) FROM public.%I r WHERE id=$1'',object_name) INTO effective USING record_id;
  effective:=effective||payload;
  IF object_name=''hr_employee_contracts'' AND effective->>''end_date'' IS NOT NULL AND (effective->>''end_date'')::date<(effective->>''start_date'')::date THEN RAISE EXCEPTION ''RH_INVALID_CONTRACT_PERIOD''; END IF;
  IF object_name=''hr_employees'' AND effective->>''arrival_date'' IS NOT NULL AND effective->>''departure_date'' IS NOT NULL AND (effective->>''departure_date'')::date<(effective->>''arrival_date'')::date THEN RAISE EXCEPTION ''RH_INVALID_EMPLOYEE_PERIOD''; END IF;
  IF object_name=''hr_employees'' AND payload ? ''employment_status'' THEN
   assignments:=assignments||'',is_active=$3'';
  END IF;
  EXECUTE format(''UPDATE public.%I SET');
 patched:=replace(patched,'USING payload,record_id;','USING payload,record_id,(payload->>''employment_status'') NOT IN (''archived'',''departed'');');
 IF patched=original OR position('RH_PATCH_REFERENCE_TENANT' IN patched)=0 OR position('RH_WRITE_DENIED' IN patched)=0 THEN RAISE EXCEPTION 'RH_PATCH_VALIDATION_DRIFT'; END IF;
 EXECUTE patched;
END $patch$;
NOTIFY pgrst,'reload schema';
COMMIT;
