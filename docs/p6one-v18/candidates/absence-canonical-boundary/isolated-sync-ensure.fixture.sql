-- Exact definitions from Supabase DEMO, read-only catalog export. No table data.
-- get_hr_absence_entitlement_rule(uuid,uuid,uuid) normalized prosrc MD5 4fdb17787f63dafb63f55024270ec0b9
CREATE OR REPLACE FUNCTION public.get_hr_absence_entitlement_rule(target_organization_id uuid, target_contract_type_id uuid, target_absence_type_id uuid)
 RETURNS hr_absence_entitlement_rules
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  selected_rule public.hr_absence_entitlement_rules%rowtype;
begin
  select rule.*
  into selected_rule
  from public.hr_absence_entitlement_rules rule
  where rule.organization_id =
    target_organization_id
    and rule.absence_type_id =
      target_absence_type_id
    and rule.is_active = true
    and (
      rule.contract_type_id =
        target_contract_type_id
      or rule.contract_type_id is null
    )
  order by
    (
      rule.contract_type_id =
      target_contract_type_id
    ) desc
  limit 1;

  return selected_rule;
end;
$function$;

-- recalculate_hr_absence_balance(uuid) normalized prosrc MD5 b5bc66627355a2625124205b3bea084d
CREATE OR REPLACE FUNCTION public.recalculate_hr_absence_balance(target_balance_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  target_balance public.hr_absence_balances%rowtype;
  calculated_consumed numeric := 0;
  calculated_pending numeric := 0;
begin
  select *
  into target_balance
  from public.hr_absence_balances balance
  where balance.id = target_balance_id;

  if target_balance.id is null then
    return;
  end if;

  select
    coalesce(
      sum(request.requested_amount)
        filter (
          where request.status = 'approved'
            and request.is_archived = false
        ),
      0
    ),

    coalesce(
      sum(request.requested_amount)
        filter (
          where request.status in (
            'submitted',
            'manager_approved'
          )
            and request.is_archived = false
        ),
      0
    )
  into
    calculated_consumed,
    calculated_pending
  from public.hr_absence_requests request
  where request.balance_id =
    target_balance_id;

  update public.hr_absence_balances
  set
    consumed_amount =
      calculated_consumed,

    pending_amount =
      calculated_pending,

    calculated_at = now(),

    updated_at = now()
  where id = target_balance_id;
end;
$function$;

-- ensure_hr_absence_balance(uuid) normalized prosrc MD5 3287254fb780dc9260b5fbdb04721527
CREATE OR REPLACE FUNCTION public.ensure_hr_absence_balance(target_request_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  target_request public.hr_absence_requests%rowtype;
  entitlement_rule public.hr_absence_entitlement_rules%rowtype;

  selected_balance_id uuid;

  target_period_start date;
  target_period_end date;

  target_entitlement numeric := 0;
begin
  select *
  into target_request
  from public.hr_absence_requests request
  where request.id = target_request_id;

  if target_request.id is null then
    return null;
  end if;

  target_period_start :=
    make_date(
      extract(
        year from target_request.start_date
      )::integer,
      1,
      1
    );

  target_period_end :=
    make_date(
      extract(
        year from target_request.start_date
      )::integer,
      12,
      31
    );

  entitlement_rule :=
    public.get_hr_absence_entitlement_rule(
      target_request.organization_id,
      target_request.contract_type_id,
      target_request.absence_type_id
    );

  target_entitlement :=
    coalesce(
      entitlement_rule.annual_entitlement,
      0
    );

  insert into public.hr_absence_balances (
    organization_id,
    employee_id,
    absence_type_id,
    period_start,
    period_end,
    entitlement_rule_id,
    annual_entitlement,
    opening_balance,
    accrued_amount,
    adjustment_amount,
    consumed_amount,
    pending_amount,
    calculated_at
  )
  values (
    target_request.organization_id,
    target_request.employee_id,
    target_request.absence_type_id,
    target_period_start,
    target_period_end,
    entitlement_rule.id,
    target_entitlement,
    0,
    target_entitlement,
    0,
    0,
    0,
    now()
  )
  on conflict (
    organization_id,
    employee_id,
    absence_type_id,
    period_start,
    period_end
  )
  do update
  set
    entitlement_rule_id =
      excluded.entitlement_rule_id,

    annual_entitlement =
      excluded.annual_entitlement,

    accrued_amount =
      excluded.accrued_amount,

    calculated_at = now(),

    updated_at = now()
  returning id
  into selected_balance_id;

  update public.hr_absence_requests
  set balance_id =
    selected_balance_id
  where id = target_request_id
    and balance_id is distinct from
      selected_balance_id;

  return selected_balance_id;
end;
$function$;

-- sync_hr_absence_request_balance() normalized prosrc MD5 546ca48bc70dd67bb13babe51cb8c20c
CREATE OR REPLACE FUNCTION public.sync_hr_absence_request_balance()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  selected_balance_id uuid;
begin

  -- NEXA_UNPAID_BALANCE_EXCEPTION: the only synthetic unpaid booking at this scope.
  IF TG_OP IN ('INSERT','UPDATE') AND NEW.id='da8206a6-b267-4837-b309-7d3bbfd271f7'
     AND NEW.organization_id='d3600000-0000-4000-8002-000000000000'
     AND NEW.employee_id='0196edd0-6c0e-47e2-9cb9-8ff494f9b806'
     AND NEW.start_date=DATE '2027-03-03' AND NEW.end_date=DATE '2027-03-03'
     AND NEW.balance_id IS NULL
     AND EXISTS(SELECT 1 FROM public.hr_absence_types t WHERE t.id=NEW.absence_type_id
       AND t.organization_id=NEW.organization_id AND t.code='SANS_SOLDE' AND t.is_paid=false)
  THEN RETURN NEW; END IF;
  if tg_op = 'DELETE' then
    if old.balance_id is not null then
      perform
        public.recalculate_hr_absence_balance(
          old.balance_id
        );
    end if;

    return old;
  end if;

  selected_balance_id :=
    public.ensure_hr_absence_balance(
      new.id
    );

  if old.balance_id is not null
    and old.balance_id is distinct from
      selected_balance_id
  then
    perform
      public.recalculate_hr_absence_balance(
        old.balance_id
      );
  end if;

  if selected_balance_id is not null then
    perform
      public.recalculate_hr_absence_balance(
        selected_balance_id
      );
  end if;

  return new;
end;
$function$;
