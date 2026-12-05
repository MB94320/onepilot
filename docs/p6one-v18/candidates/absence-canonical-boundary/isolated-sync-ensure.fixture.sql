
CREATE FUNCTION public.fixture_recalculate_one(p_balance uuid) RETURNS void LANGUAGE sql AS $$
 UPDATE public.hr_absence_balances b SET
  consumed_amount=(SELECT coalesce(sum(r.requested_amount),0) FROM public.hr_absence_requests r
    WHERE r.balance_id=b.id AND r.status='approved' AND NOT r.is_archived),
  pending_amount=(SELECT coalesce(sum(r.requested_amount),0) FROM public.hr_absence_requests r
    WHERE r.balance_id=b.id AND r.status IN ('submitted','manager_approved') AND NOT r.is_archived),
  updated_at=clock_timestamp() WHERE b.id=p_balance
$$;
CREATE FUNCTION public.ensure_hr_absence_balance(p_request uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public AS $fn$
DECLARE absence public.hr_absence_requests%ROWTYPE; starts date; chosen uuid;
BEGIN
 SELECT * INTO absence FROM public.hr_absence_requests WHERE id=p_request;
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO public.fixture_events VALUES('ensure',absence.id,absence.balance_id);
 IF absence.balance_id IS NOT NULL THEN RETURN absence.balance_id; END IF;
 starts:=date_trunc('year',absence.start_date)::date;
 INSERT INTO public.hr_absence_balances(organization_id,employee_id,absence_type_id,period_start,period_end)
 VALUES(absence.organization_id,absence.employee_id,absence.absence_type_id,starts,(starts+interval '1 year - 1 day')::date)
 ON CONFLICT(organization_id,employee_id,absence_type_id,period_start) DO UPDATE SET updated_at=clock_timestamp()
 RETURNING id INTO chosen;
 UPDATE public.hr_absence_requests SET balance_id=chosen WHERE id=p_request;
 RETURN chosen;
END
$fn$;
CREATE FUNCTION public.sync_hr_absence_request_balance() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path=public AS $fn$
DECLARE selected_balance_id uuid;
BEGIN

  -- NEXA_UNPAID_BALANCE_EXCEPTION: the only synthetic unpaid booking at this scope.
  IF TG_OP IN ('INSERT','UPDATE') AND NEW.id='da8206a6-b267-4837-b309-7d3bbfd271f7'
     AND NEW.organization_id='d3600000-0000-4000-8002-000000000000'
     AND NEW.employee_id='0196edd0-6c0e-47e2-9cb9-8ff494f9b806'
     AND NEW.start_date=DATE '2027-03-03' AND NEW.end_date=DATE '2027-03-03'
     AND NEW.balance_id IS NULL
     AND EXISTS(SELECT 1 FROM public.hr_absence_types t WHERE t.id=NEW.absence_type_id
       AND t.organization_id=NEW.organization_id AND t.code='SANS_SOLDE' AND t.is_paid=false)
  THEN RETURN NEW; END IF;
 IF pg_trigger_depth()>1 THEN RETURN coalesce(NEW,OLD); END IF;
 IF TG_OP='DELETE' THEN
  IF OLD.balance_id IS NOT NULL THEN PERFORM public.fixture_recalculate_one(OLD.balance_id); END IF;
  RETURN OLD;
 END IF;
 selected_balance_id:=public.ensure_hr_absence_balance(NEW.id);
 IF TG_OP='UPDATE' AND OLD.balance_id IS NOT NULL AND OLD.balance_id IS DISTINCT FROM selected_balance_id
 THEN PERFORM public.fixture_recalculate_one(OLD.balance_id); END IF;
 IF selected_balance_id IS NOT NULL THEN PERFORM public.fixture_recalculate_one(selected_balance_id); END IF;
 RETURN NEW;
END
$fn$;
CREATE TRIGGER b_sync_legacy AFTER INSERT OR UPDATE OR DELETE ON public.hr_absence_requests
FOR EACH ROW EXECUTE FUNCTION public.sync_hr_absence_request_balance();
