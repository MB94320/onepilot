BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DROP FUNCTION public.p6one_hr_absence_operate(uuid,uuid,timestamptz,text,jsonb,text);
DROP FUNCTION public.p6one_hr_absence_history(uuid,uuid);
DROP FUNCTION public.p6one_hr_absence_preview(uuid,uuid,date,date,text,text);
DROP FUNCTION public.p6one_hr_absence_register(uuid,date,date);
DROP FUNCTION p6one_hr_absence_access_private.operate(uuid,uuid,timestamptz,text,jsonb,text);
DROP FUNCTION p6one_hr_absence_access_private.history(uuid,uuid);
DROP FUNCTION p6one_hr_absence_access_private.preview(uuid,uuid,date,date,text,text);
DROP FUNCTION p6one_hr_absence_access_private.register(uuid,date,date);
DROP FUNCTION p6one_hr_absence_access_private.actions(text,boolean,uuid,uuid,timestamptz,boolean,uuid,boolean,boolean,boolean,boolean,boolean,boolean);
DROP FUNCTION p6one_hr_absence_access_private.interval_ok(date,date);
DROP FUNCTION p6one_hr_absence_access_private.context(uuid);
DROP SCHEMA p6one_hr_absence_access_private;
CREATE OR REPLACE FUNCTION public.validate_hr_absence_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  if old.status = 'draft'
    and new.status in (
      'submitted',
      'cancelled'
    )
  then
    return new;
  end if;

  if old.status = 'submitted'
    and new.status in (
      'manager_approved',
      'rejected',
      'cancelled'
    )
  then
    return new;
  end if;

  if old.status = 'manager_approved'
    and new.status in (
      'approved',
      'rejected',
      'cancelled'
    )
  then
    return new;
  end if;

  if old.status = 'rejected'
    and new.status = 'draft'
  then
    return new;
  end if;

  raise exception
    'Transition de statut interdite : % vers %.',
    old.status,
    new.status;
end;
$function$;
NOTIFY pgrst,'reload schema';
COMMIT;
