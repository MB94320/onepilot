-- P6ONE SIRH V11 : restitution des deux corps hébergés exacts.

BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $check$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.calculate_hr_absence_amount(uuid,date,date,text,text)') AND p.prosecdef IS FALSE AND md5(replace(p.prosrc,chr(13),''))='44e3885a311779442953261edb360f25') THEN RAISE EXCEPTION 'SIRH_ABSENCE_CALCULATION_VERSION_MISMATCH'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.set_hr_absence_calculation()') AND p.prosecdef IS FALSE AND md5(replace(p.prosrc,chr(13),''))='160fb58308972a1609e57840d6487c9a') THEN RAISE EXCEPTION 'SIRH_ABSENCE_CALCULATION_VERSION_MISMATCH'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid='public.hr_absence_requests'::regclass AND t.tgname='hr_absence_requests_set_calculation' AND t.tgfoid='public.set_hr_absence_calculation()'::regprocedure AND t.tgenabled='O') THEN RAISE EXCEPTION 'SIRH_ABSENCE_CALCULATION_TRIGGER_MISMATCH'; END IF;
END $check$;

CREATE OR REPLACE FUNCTION public.calculate_hr_absence_amount(target_employee_id uuid, target_start_date date, target_end_date date, target_start_period text DEFAULT 'full_day'::text, target_end_period text DEFAULT 'full_day'::text)
 RETURNS TABLE(calendar_days numeric, working_days numeric, holiday_days numeric, non_working_days numeric, requested_amount numeric, holiday_calendar_id uuid, work_schedule_id uuid, contract_type_id uuid, calculation_details jsonb)
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  target_holiday_calendar_id uuid := null;
  target_work_schedule_id uuid := null;
  target_contract_type_id uuid := null;
begin
  if target_start_date is null or target_end_date is null then
    raise exception 'Les dates de début et de fin sont obligatoires.';
  end if;

  if target_end_date < target_start_date then
    raise exception 'La date de fin ne peut pas précéder la date de début.';
  end if;

  return query
  with days as (
    select generate_series(target_start_date, target_end_date, interval '1 day')::date as day_date
  ), calculated as (
    select
      day_date,
      extract(isodow from day_date)::int as iso_weekday,
      extract(isodow from day_date)::int in (6, 7) as is_weekend,
      public.is_french_public_holiday(day_date) as is_holiday,
      case
        when extract(isodow from day_date)::int in (6, 7) then 0::numeric
        when public.is_french_public_holiday(day_date) then 0::numeric
        when target_start_date = target_end_date then
          case
            when coalesce(target_start_period, 'full_day') = 'afternoon'
             and coalesce(target_end_period, 'full_day') = 'morning'
              then 0::numeric
            when coalesce(target_start_period, 'full_day') in ('morning', 'afternoon')
             and coalesce(target_end_period, 'full_day') in ('morning', 'afternoon')
              then 0.5::numeric
            else 1::numeric
          end
        when day_date = target_start_date
         and coalesce(target_start_period, 'full_day') = 'afternoon'
          then 0.5::numeric
        when day_date = target_end_date
         and coalesce(target_end_period, 'full_day') = 'morning'
          then 0.5::numeric
        else 1::numeric
      end as day_amount
    from days
  )
  select
    count(*)::numeric as calendar_days,
    coalesce(sum(day_amount), 0)::numeric as working_days,
    count(*) filter (where is_holiday and not is_weekend)::numeric as holiday_days,
    count(*) filter (where is_weekend)::numeric as non_working_days,
    coalesce(sum(day_amount), 0)::numeric as requested_amount,
    target_holiday_calendar_id,
    target_work_schedule_id,
    target_contract_type_id,
    jsonb_build_object(
      'method', 'fr_public_holidays_and_half_days_v5',
      'calendar_days', count(*)::numeric,
      'working_days', coalesce(sum(day_amount), 0)::numeric,
      'holiday_days', count(*) filter (where is_holiday and not is_weekend)::numeric,
      'non_working_days', count(*) filter (where is_weekend)::numeric,
      'days', coalesce(
        jsonb_agg(
          jsonb_build_object(
            'date', day_date,
            'amount', day_amount,
            'source', case
              when is_weekend then 'weekend_excluded_v5'
              when is_holiday then 'french_public_holiday_excluded_v5'
              when day_amount = 0.5 then 'half_day_v5'
              else 'working_day_v5'
            end,
            'iso_weekday', iso_weekday,
            'is_weekend', is_weekend,
            'is_holiday', is_holiday,
            'is_working_day', day_amount > 0
          )
          order by day_date
        ),
        '[]'::jsonb
      )
    )
  from calculated;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_hr_absence_calculation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  calculation record;
begin
  select *
  into calculation
  from public.calculate_hr_absence_amount(
    new.employee_id,
    new.start_date,
    new.end_date,
    new.start_period,
    new.end_period
  );

  new.calendar_days :=
    calculation.calendar_days;

  new.working_days :=
    calculation.working_days;

  new.holiday_days :=
    calculation.holiday_days;

  new.non_working_days :=
    calculation.non_working_days;

  new.requested_amount :=
    calculation.requested_amount;

  new.holiday_calendar_id :=
    calculation.holiday_calendar_id;

  new.work_schedule_id :=
    calculation.work_schedule_id;

  new.contract_type_id :=
    calculation.contract_type_id;

  new.calculation_details :=
    calculation.calculation_details;

  return new;
end;
$function$;

NOTIFY pgrst,'reload schema';

COMMIT;
