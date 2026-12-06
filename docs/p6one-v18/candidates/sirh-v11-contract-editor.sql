BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF to_regprocedure('public.p6one_hr_contract_editor_read(uuid,uuid)') IS NOT NULL OR EXISTS(
  SELECT FROM (VALUES
    ('public.update_hr_employee_with_contract(uuid,jsonb)','4c94c2eec5534896f3c8720878f71b34',true),
    ('public.p6one_hr_apply_resource_patch(uuid,uuid,jsonb,jsonb)','f235a1697bd4c785e71f109a4eff3415',false)
  ) expected(signature,digest,definer) WHERE NOT EXISTS(
   SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature) AND p.prosecdef=expected.definer
    AND p.proowner='postgres'::regrole AND md5(replace(p.prosrc,chr(13),''))=expected.digest
  )
 ) THEN RAISE EXCEPTION 'SIRH_CONTRACT_EDITOR_DEPENDENCY_MISMATCH'; END IF;
END
$precondition$;
CREATE FUNCTION public.p6one_hr_contract_editor_read(p_organization_id uuid,p_employee_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE item jsonb; employee jsonb; sites jsonb; departments jsonb; jobs jsonb; functions jsonb; managers jsonb; types jsonb; schedules jsonb; profiles jsonb;
BEGIN
 IF p_employee_id IS NULL OR p_organization_id IS NULL OR NOT coalesce((auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
    AND p6one_session_read.require_active(true) IS NOT NULL
    AND public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin')
    AND public.p6one_authorize(p_organization_id,'resources','READ','tenant',NULL) IS TRUE
    AND public.p6one_authorize(p_organization_id,'resources','ADMIN','tenant',NULL) IS TRUE
    AND public.p6one_authorize(p_organization_id,'resources','READ','reporting',p_organization_id) IS TRUE),false)
  OR NOT EXISTS(SELECT FROM public.hr_employees e WHERE e.organization_id=p_organization_id AND e.id=p_employee_id)
 THEN RAISE EXCEPTION 'RH_CONTRACT_EDITOR_DENIED' USING ERRCODE='42501'; END IF;
 SELECT to_jsonb(contract) INTO item FROM (SELECT c.id,c.organization_id,c.employee_id,c.updated_at,c.contract_type_id,c.work_schedule_id,c.start_date,c.end_date,
    c.employment_status,c.working_time_type,c.activity_rate,c.weekly_hours,c.annual_working_days,c.annual_gross_salary,
    c.employer_charge_rate,c.probation_start_date,c.probation_end_date,c.probation_duration_months,c.probation_renewable,
    c.notice_duration_months,c.status,c.comments,c.compensation_mode,c.employer_charge_profile_id,c.external_daily_rate,
    c.external_hourly_rate,c.external_overhead_rate,c.daily_working_hours,c.cost_currency,c.weekly_pattern,c.weekly_work_pattern,
    c.leave_acquisition_start_month,c.paid_leave_annual_entitlement,c.rtt_annual_entitlement,c.rtt_employer_annual_entitlement,
    c.rtt_employee_annual_entitlement,c.leave_prorata_on_arrival,c.leave_prorata_on_departure,c.leave_carryover_allowed,
    c.maximum_leave_carryover
  FROM public.hr_employee_contracts c
  WHERE c.organization_id=p_organization_id AND c.employee_id=p_employee_id AND c.is_primary AND c.is_active
  ORDER BY c.created_at DESC,c.id LIMIT 1) contract;
 SELECT to_jsonb(e) INTO employee FROM (
   SELECT id,organization_id,updated_at,title,first_name,last_name,preferred_name,birth_date,birth_city,birth_country_code,
     professional_email,personal_email,professional_phone,personal_phone,address_line_1,address_line_2,postal_code,
     city,region,country_code,site_id,site_free_text,department_id,department_free_text,job_id,job_free_text,
     function_id,function_free_text,manager_employee_id,arrival_date,departure_date,experience_years,employment_status,comments
   FROM public.hr_employees WHERE organization_id=p_organization_id AND id=p_employee_id) e;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO sites FROM
   (SELECT id,code,name FROM public.hr_sites WHERE organization_id=p_organization_id AND is_active ORDER BY name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO departments FROM
   (SELECT id,code,name FROM public.hr_departments WHERE organization_id=p_organization_id AND is_active ORDER BY name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO jobs FROM
   (SELECT id,code,name FROM public.hr_jobs WHERE organization_id=p_organization_id AND is_active ORDER BY name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO functions FROM
   (SELECT id,code,name FROM public.hr_functions WHERE organization_id=p_organization_id AND is_active ORDER BY name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.full_name,row.id),'[]') INTO managers FROM
   (SELECT id,employee_number,concat_ws(' ',first_name,last_name) AS full_name FROM public.hr_employees
    WHERE organization_id=p_organization_id AND id<>p_employee_id AND is_active ORDER BY full_name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg((to_jsonb(row)-'display_order') ORDER BY row.display_order,row.id),'[]') INTO types FROM
   (SELECT id,code,name,employment_category,employment_status,default_probation_months,default_notice_months,display_order
    FROM public.hr_contract_types WHERE organization_id=p_organization_id AND is_active ORDER BY display_order,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.name,row.id),'[]') INTO schedules FROM
   (SELECT id,code,name,schedule_type,weekly_hours,annual_working_days,monday_hours,tuesday_hours,wednesday_hours,
       thursday_hours,friday_hours,saturday_hours,sunday_hours
    FROM public.hr_work_schedules WHERE organization_id=p_organization_id AND is_active ORDER BY name,id LIMIT 1001) row;
 SELECT coalesce(jsonb_agg((to_jsonb(row)-'display_order') ORDER BY row.display_order,row.id),'[]') INTO profiles FROM
   (SELECT id,code,name,charge_rate,is_default,display_order
    FROM public.hr_employer_charge_profiles WHERE organization_id=p_organization_id AND is_active ORDER BY display_order,id LIMIT 1001) row;
 IF greatest(jsonb_array_length(sites),jsonb_array_length(departments),jsonb_array_length(jobs),jsonb_array_length(functions),
  jsonb_array_length(managers),jsonb_array_length(types),jsonb_array_length(schedules),jsonb_array_length(profiles))>1000
 THEN RAISE EXCEPTION 'RH_CONTRACT_REFERENCE_INCOMPLETE' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('organizationId',p_organization_id,'employeeId',p_employee_id,
   'employee',employee,'contract',item,'references',jsonb_build_object('sites',sites,'departments',departments,
   'jobs',jobs,'functions',functions,'managers',managers,'contractTypes',types,'workSchedules',schedules,'chargeProfiles',profiles));
END
$body$;
ALTER FUNCTION public.p6one_hr_contract_editor_read(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_contract_editor_read(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_contract_editor_read(uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.update_hr_employee_with_contract(target_employee_id uuid, changes jsonb)
 RETURNS TABLE(employee_id uuid, employee_number text, contract_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  current_employee public.hr_employees%rowtype;
  current_contract public.hr_employee_contracts%rowtype;

  selected_site_id uuid;
  selected_department_id uuid;
  selected_job_id uuid;
  selected_function_id uuid;
  selected_manager_id uuid;

  selected_contract_type_id uuid;
  selected_work_schedule_id uuid;
  selected_charge_profile_id uuid;

  updated_contract_id uuid;
  structured boolean;
  applies_contract boolean;
  checked_start date;
  checked_end date;
begin
  IF jsonb_typeof(changes) IS DISTINCT FROM 'object' OR octet_length(changes::text)>64000
  THEN RAISE EXCEPTION 'RH_INVALID_PATCH' USING ERRCODE='22023'; END IF;
  structured:=changes ?| ARRAY['employee_patch','contract_patch','expected_employee_updated_at','expected_contract_updated_at','expected_contract_id'];
  IF structured AND (jsonb_typeof(changes->'employee_patch') IS DISTINCT FROM 'object'
    OR jsonb_typeof(changes->'contract_patch') IS DISTINCT FROM 'object')
  THEN RAISE EXCEPTION 'RH_INVALID_PATCH' USING ERRCODE='22023'; END IF;

  SELECT * INTO current_employee FROM public.hr_employees employee WHERE employee.id=target_employee_id;
  IF NOT FOUND OR NOT coalesce((auth.uid() IS NOT NULL AND auth.jwt()->>'aal'='aal2'
    AND p6one_session_read.require_active(true) IS NOT NULL
    AND public.current_organization_role(current_employee.organization_id) IN ('tenant_owner','tenant_admin')
    AND public.p6one_authorize(current_employee.organization_id,'resources','READ','tenant',NULL) IS TRUE
    AND public.p6one_authorize(current_employee.organization_id,'resources','ADMIN','tenant',NULL) IS TRUE
    AND public.p6one_authorize(current_employee.organization_id,'resources','READ','reporting',current_employee.organization_id) IS TRUE),false)
   OR public.p6one_authorize(current_employee.organization_id,'resources','WRITE','tenant',NULL) IS NOT TRUE
  THEN RAISE EXCEPTION 'RH_CONTRACT_EDITOR_DENIED' USING ERRCODE='42501'; END IF;
  SELECT * INTO STRICT current_employee FROM public.hr_employees employee
   WHERE employee.id=target_employee_id AND employee.organization_id=current_employee.organization_id FOR UPDATE;
  IF structured AND (changes->>'expected_employee_updated_at' IS NULL OR current_employee.updated_at IS DISTINCT FROM
    (changes->>'expected_employee_updated_at')::timestamptz)
  THEN RAISE EXCEPTION 'RH_STALE_RESOURCE'; END IF;

  select *
  into current_contract
  from public.hr_employee_contracts contract
  where contract.employee_id = target_employee_id
    and contract.organization_id =
        current_employee.organization_id
    and contract.is_primary = true
    and contract.is_active = true
  order by contract.created_at desc,contract.id
  limit 1
  for update;

  applies_contract:=CASE WHEN structured THEN changes->'contract_patch'<>'{}'::jsonb
    ELSE changes ?| ARRAY['contract_type_id','work_schedule_id','contract_start_date','contract_end_date','contract_status',
      'contract_employment_status','working_time_type','activity_rate','weekly_hours','annual_working_days','daily_working_hours',
      'compensation_mode','annual_gross_salary','employer_charge_profile_id','employer_charge_rate',
      'external_daily_rate','external_hourly_rate','external_overhead_rate','contract_comments'] END;
  IF structured AND ((current_contract.id IS NOT NULL AND (changes->>'expected_contract_updated_at' IS NULL
      OR current_contract.updated_at IS DISTINCT FROM (changes->>'expected_contract_updated_at')::timestamptz))
    OR (changes ? 'expected_contract_id' AND current_contract.id IS DISTINCT FROM (changes->>'expected_contract_id')::uuid)
    OR (current_contract.id IS NULL AND (applies_contract OR changes->>'expected_contract_updated_at' IS NOT NULL)))
  THEN RAISE EXCEPTION 'RH_STALE_CONTRACT'; END IF;
  updated_contract_id:=current_contract.id;
  IF applies_contract AND current_contract.id IS NOT NULL THEN
   checked_start:=CASE WHEN structured AND changes->'contract_patch' ? 'start_date' THEN (changes->'contract_patch'->>'start_date')::date
     WHEN changes ? 'contract_start_date' THEN nullif(changes->>'contract_start_date','')::date ELSE current_contract.start_date END;
   checked_end:=CASE WHEN structured AND changes->'contract_patch' ? 'end_date' THEN (changes->'contract_patch'->>'end_date')::date
     WHEN changes ? 'contract_end_date' THEN nullif(changes->>'contract_end_date','')::date ELSE current_contract.end_date END;
   IF checked_start IS NULL OR NOT isfinite(checked_start) OR checked_end IS NOT NULL AND
       (NOT isfinite(checked_end) OR checked_end<checked_start)
   THEN RAISE EXCEPTION 'RH_CONTRACT_PERIOD_INVALID' USING ERRCODE='22023'; END IF;
   IF ROW(checked_start,checked_end) IS DISTINCT FROM ROW(current_contract.start_date,current_contract.end_date)
    AND EXISTS(SELECT FROM public.hr_employee_contracts c WHERE c.organization_id=current_employee.organization_id
      AND c.employee_id=current_employee.id AND c.id<>current_contract.id AND c.is_primary
      AND c.status IN ('signed','active','ended')
      AND daterange(c.start_date,c.end_date,'[]') && daterange(checked_start,checked_end,'[]'))
   THEN RAISE EXCEPTION 'RH_CONTRACT_PERIOD_OVERLAP' USING ERRCODE='22023'; END IF;
   IF structured THEN
    changes:=changes||jsonb_build_object('contract_start_date',checked_start,'contract_end_date',checked_end);
   END IF;
  END IF;

  -- ==========================================================
  -- Référentiels collaborateurs
  -- ==========================================================

  selected_site_id :=
    case
      when changes ? 'site_id'
      then nullif(changes ->> 'site_id', '')::uuid
      else current_employee.site_id
    end;

  selected_department_id :=
    case
      when changes ? 'department_id'
      then nullif(
        changes ->> 'department_id',
        ''
      )::uuid
      else current_employee.department_id
    end;

  selected_job_id :=
    case
      when changes ? 'job_id'
      then nullif(changes ->> 'job_id', '')::uuid
      else current_employee.job_id
    end;

  selected_function_id :=
    case
      when changes ? 'function_id'
      then nullif(
        changes ->> 'function_id',
        ''
      )::uuid
      else current_employee.function_id
    end;

  selected_manager_id :=
    case
      when changes ? 'manager_id'
      then nullif(changes ->> 'manager_id', '')::uuid
      else current_employee.manager_employee_id
    end;

  if selected_site_id is not null
     and not exists (
       select 1
       from public.hr_sites site
       where site.id = selected_site_id
         and site.organization_id =
             current_employee.organization_id
         and site.is_active = true
     ) then
    raise exception
      'Le site sélectionné est invalide.';
  end if;

  if selected_department_id is not null
     and not exists (
       select 1
       from public.hr_departments department
       where department.id =
             selected_department_id
         and department.organization_id =
             current_employee.organization_id
         and department.is_active = true
     ) then
    raise exception
      'Le département sélectionné est invalide.';
  end if;

  if selected_job_id is not null
     and not exists (
       select 1
       from public.hr_jobs job
       where job.id = selected_job_id
         and job.organization_id =
             current_employee.organization_id
         and job.is_active = true
     ) then
    raise exception
      'Le métier sélectionné est invalide.';
  end if;

  if selected_function_id is not null
     and not exists (
       select 1
       from public.hr_functions function_row
       where function_row.id =
             selected_function_id
         and function_row.organization_id =
             current_employee.organization_id
         and function_row.is_active = true
     ) then
    raise exception
      'La fonction sélectionnée est invalide.';
  end if;

  if selected_manager_id = target_employee_id then
    raise exception
      'Un collaborateur ne peut pas être son propre manager.';
  end if;

  if selected_manager_id is not null
     and not exists (
       select 1
       from public.hr_employees manager
       where manager.id = selected_manager_id
         and manager.organization_id =
             current_employee.organization_id
         and manager.is_active = true
     ) then
    raise exception
      'Le manager sélectionné est invalide.';
  end if;

  -- ==========================================================
  -- Contrôles métier
  -- ==========================================================

  if changes ? 'first_name'
     and length(
       trim(changes ->> 'first_name')
     ) = 0 then
    raise exception
      'Le prénom est obligatoire.';
  end if;

  if changes ? 'last_name'
     and length(
       trim(changes ->> 'last_name')
     ) = 0 then
    raise exception
      'Le nom est obligatoire.';
  end if;

  if changes ? 'professional_email'
     and nullif(
       trim(changes ->> 'professional_email'),
       ''
     ) is not null
     and exists (
       select 1
       from public.hr_employees employee
       where employee.organization_id =
             current_employee.organization_id
         and employee.id <> target_employee_id
         and lower(employee.professional_email) =
             lower(
               trim(
                 changes ->> 'professional_email'
               )
             )
     ) then
    raise exception
      'Cette adresse email professionnelle est déjà utilisée.';
  end if;

  -- ==========================================================
  -- Mise à jour du collaborateur
  -- ==========================================================

  update public.hr_employees
  set
    title =
      case
        when changes ? 'title'
        then nullif(
          trim(changes ->> 'title'),
          ''
        )
        else title
      end,

    first_name =
      case
        when changes ? 'first_name'
        then trim(changes ->> 'first_name')
        else first_name
      end,

    last_name =
      case
        when changes ? 'last_name'
        then trim(changes ->> 'last_name')
        else last_name
      end,

    preferred_name =
      case
        when changes ? 'preferred_name'
        then nullif(
          trim(changes ->> 'preferred_name'),
          ''
        )
        else preferred_name
      end,

    professional_email =
      case
        when changes ? 'professional_email'
        then nullif(
          lower(
            trim(
              changes ->> 'professional_email'
            )
          ),
          ''
        )
        else professional_email
      end,

    professional_phone =
      case
        when changes ? 'professional_phone'
        then nullif(
          trim(
            changes ->> 'professional_phone'
          ),
          ''
        )
        else professional_phone
      end,

    personal_email =
      case
        when changes ? 'personal_email'
        then nullif(
          lower(
            trim(
              changes ->> 'personal_email'
            )
          ),
          ''
        )
        else personal_email
      end,

    personal_phone =
      case
        when changes ? 'personal_phone'
        then nullif(
          trim(changes ->> 'personal_phone'),
          ''
        )
        else personal_phone
      end,

    arrival_date =
      case
        when changes ? 'arrival_date'
        then nullif(
          changes ->> 'arrival_date',
          ''
        )::date
        else arrival_date
      end,

    departure_date =
      case
        when changes ? 'departure_date'
        then nullif(
          changes ->> 'departure_date',
          ''
        )::date
        else departure_date
      end,

    experience_years =
      case
        when changes ? 'experience_years'
        then coalesce(
          nullif(
            changes ->> 'experience_years',
            ''
          )::numeric,
          0
        )
        else experience_years
      end,

    employment_status =
      case
        when changes ? 'employment_status'
        then changes ->> 'employment_status'
        else employment_status
      end,

    site_id = selected_site_id,
    department_id = selected_department_id,
    job_id = selected_job_id,
    function_id = selected_function_id,
    manager_employee_id = selected_manager_id,

    comments =
      case
        when changes ? 'comments'
        then nullif(
          trim(changes ->> 'comments'),
          ''
        )
        else comments
      end,

    updated_by = auth.uid(),
    updated_at = now()

  where id = target_employee_id;

  -- ==========================================================
  -- Mise à jour du contrat principal
  -- ==========================================================

  if current_contract.id is not null and applies_contract then
    selected_contract_type_id :=
      case
        when changes ? 'contract_type_id'
        then nullif(
          changes ->> 'contract_type_id',
          ''
        )::uuid
        else current_contract.contract_type_id
      end;

    selected_work_schedule_id :=
      case
        when changes ? 'work_schedule_id'
        then nullif(
          changes ->> 'work_schedule_id',
          ''
        )::uuid
        else current_contract.work_schedule_id
      end;

    selected_charge_profile_id :=
      case
        when changes ?
             'employer_charge_profile_id'
        then nullif(
          changes ->>
          'employer_charge_profile_id',
          ''
        )::uuid
        else
          current_contract.employer_charge_profile_id
      end;

    if selected_contract_type_id is not null
       and not exists (
         select 1
         from public.hr_contract_types contract_type
         where contract_type.id =
               selected_contract_type_id
           and contract_type.organization_id =
               current_employee.organization_id
           and contract_type.is_active = true
       ) then
      raise exception
        'Le type de contrat sélectionné est invalide.';
    end if;

    if selected_work_schedule_id is not null
       and not exists (
         select 1
         from public.hr_work_schedules schedule
         where schedule.id =
               selected_work_schedule_id
           and schedule.organization_id =
               current_employee.organization_id
           and schedule.is_active = true
       ) then
      raise exception
        'Le rythme de travail sélectionné est invalide.';
    end if;

    if selected_charge_profile_id is not null
       and not exists (
         select 1
         from public.hr_employer_charge_profiles profile
         where profile.id =
               selected_charge_profile_id
           and profile.organization_id =
               current_employee.organization_id
           and profile.is_active = true
       ) then
      raise exception
        'Le profil de charges est invalide.';
    end if;

    update public.hr_employee_contracts
    set
      contract_type_id =
        selected_contract_type_id,

      work_schedule_id =
        selected_work_schedule_id,

      start_date =
        case
          when changes ? 'contract_start_date'
          then nullif(
            changes ->> 'contract_start_date',
            ''
          )::date
          else start_date
        end,

      end_date =
        case
          when changes ? 'contract_end_date'
          then nullif(
            changes ->> 'contract_end_date',
            ''
          )::date
          else end_date
        end,

      status =
        case
          when changes ? 'contract_status'
          then changes ->> 'contract_status'
          else status
        end,

      employment_status =
        case
          when changes ?
               'contract_employment_status'
          then changes ->>
               'contract_employment_status'
          else employment_status
        end,

      working_time_type =
        case
          when changes ? 'working_time_type'
          then changes ->> 'working_time_type'
          else working_time_type
        end,

      activity_rate =
        case
          when changes ? 'activity_rate'
          then nullif(
            changes ->> 'activity_rate',
            ''
          )::numeric
          else activity_rate
        end,

      weekly_hours =
        case
          when changes ? 'weekly_hours'
          then nullif(
            changes ->> 'weekly_hours',
            ''
          )::numeric
          else weekly_hours
        end,

      annual_working_days =
        case
          when changes ? 'annual_working_days'
          then nullif(
            changes ->> 'annual_working_days',
            ''
          )::integer
          else annual_working_days
        end,

      daily_working_hours =
        case
          when changes ? 'daily_working_hours'
          then nullif(
            changes ->> 'daily_working_hours',
            ''
          )::numeric
          else daily_working_hours
        end,

      compensation_mode =
        case
          when changes ? 'compensation_mode'
          then changes ->> 'compensation_mode'
          else compensation_mode
        end,

      annual_gross_salary =
        case
          when changes ? 'annual_gross_salary'
          then nullif(
            changes ->> 'annual_gross_salary',
            ''
          )::numeric
          else annual_gross_salary
        end,

      employer_charge_profile_id =
        selected_charge_profile_id,

      employer_charge_rate =
        case
          when changes ? 'employer_charge_rate'
          then coalesce(
            nullif(
              changes ->> 'employer_charge_rate',
              ''
            )::numeric,
            0
          )
          else employer_charge_rate
        end,

      external_daily_rate =
        case
          when changes ? 'external_daily_rate'
          then nullif(
            changes ->> 'external_daily_rate',
            ''
          )::numeric
          else external_daily_rate
        end,

      external_hourly_rate =
        case
          when changes ? 'external_hourly_rate'
          then nullif(
            changes ->> 'external_hourly_rate',
            ''
          )::numeric
          else external_hourly_rate
        end,

      external_overhead_rate =
        case
          when changes ?
               'external_overhead_rate'
          then coalesce(
            nullif(
              changes ->
              'external_overhead_rate',
              'null'::jsonb
            )::text::numeric,
            0
          )
          else external_overhead_rate
        end,

      comments =
        case
          when changes ? 'contract_comments'
          then nullif(
            trim(
              changes ->> 'contract_comments'
            ),
            ''
          )
          else comments
        end,

      updated_by = auth.uid(),
      updated_at = now()

    where id = current_contract.id

    returning id
    into updated_contract_id;
  end if;

  IF structured THEN
   PERFORM public.p6one_hr_apply_resource_patch(target_employee_id,current_contract.id,
     (changes->'employee_patch')-ARRAY['site_id','department_id','job_id','function_id','manager_employee_id'],
     (changes->'contract_patch')-ARRAY['contract_type_id','work_schedule_id','employer_charge_profile_id']);
  END IF;
  return query
  select
    current_employee.id,
    current_employee.employee_number,
    updated_contract_id;
end;
$function$;
NOTIFY pgrst,'reload schema';
COMMIT;
