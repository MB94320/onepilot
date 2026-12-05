-- Roll back only the two installed RPCs and exact balance definitions. No stored records removed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';


DO $boundary_rollback$
DECLARE current_function record;
BEGIN
 FOR current_function IN SELECT * FROM (VALUES
  ('public.p6one_hr_absence_boundary()','7a67951fd65ce5327639c38b89f323c4',false,'zz_rh_absence_boundary',23),
  ('public.p6one_hr_absence_canonical_audit()','5da35244e0acebadf50aec1251814804',true,'p6one_hr_absence_canonical_audit',21)
 ) AS x(signature,body_md5,definer,trigger_name,trigger_flags)
 LOOP
  IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_trigger t ON t.tgfoid=p.oid
   WHERE p.oid=to_regprocedure(current_function.signature) AND p.prosecdef=current_function.definer
    AND md5(replace(p.prosrc,chr(13),''))=current_function.body_md5
    AND t.tgrelid='public.hr_absence_requests'::regclass AND t.tgname=current_function.trigger_name
    AND t.tgenabled='O' AND t.tgtype=current_function.trigger_flags)
  THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_BOUNDARY_ROLLBACK_MISMATCH %',current_function.signature; END IF;
 END LOOP;
END
$boundary_rollback$;
DROP TRIGGER p6one_hr_absence_canonical_audit ON public.hr_absence_requests;
DROP TRIGGER zz_rh_absence_boundary ON public.hr_absence_requests;
DROP FUNCTION public.p6one_hr_absence_canonical_audit(),public.p6one_hr_absence_boundary();
DO $trigger_bindings$
DECLARE
 expected record;
 matches name[];
BEGIN

 FOR expected IN SELECT * FROM (VALUES
  ('historical_audit','5382f5c97e8d7e75dc22bf81328847cb'),('historical_workflow_dates','975412d6730df2175ae66c6af05d6af4')
 ) AS x(label,body_md5)
 LOOP
  SELECT array_agg(t.tgname) INTO matches
  FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
  WHERE t.tgrelid='public.hr_absence_requests'::regclass AND NOT t.tgisinternal AND t.tgenabled='D'
    AND md5(replace(p.prosrc,chr(13),''))=expected.body_md5;
  IF cardinality(matches) IS DISTINCT FROM 1
  THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_LEGACY_TRIGGER_MISMATCH %',expected.label; END IF;
  EXECUTE format('ALTER TABLE public.hr_absence_requests ENABLE TRIGGER %I',matches[1]);
 END LOOP;
END
$trigger_bindings$;

DO $audit_action$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c' AND c.convalidated
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0d2c51737b6d958f66943bbbb2ed9d48')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_MISMATCH'; END IF;
 ALTER TABLE public.hr_absence_approvals DROP CONSTRAINT hr_absence_approvals_action_valid;
 ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid
  CHECK(action IN ('created','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored')) NOT VALID;
 IF NOT EXISTS(SELECT FROM public.hr_absence_approvals WHERE action='updated')
 THEN ALTER TABLE public.hr_absence_approvals VALIDATE CONSTRAINT hr_absence_approvals_action_valid; END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint c
   WHERE c.conrelid='public.hr_absence_approvals'::regclass
    AND c.conname='hr_absence_approvals_action_valid' AND c.contype='c'
    AND md5(pg_get_expr(c.conbin,c.conrelid))='0797f4aa0959ed7888d1f1e4f727c739')
 THEN RAISE EXCEPTION 'ABSENCE_CANONICAL_AUDIT_ACTION_POSTCHECK_FAILED'; END IF;
END
$audit_action$;
DO $absence_rollback$
DECLARE current_function record;
BEGIN
 FOR current_function IN SELECT * FROM (VALUES
  ('public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb)','965d485da0e2d57a7c1714ff0fb24fb8'),
  ('public.p6one_hr_decide_absence(uuid,timestamptz,text,text)','63b49b49d40137bc62b83796e39096a4')
 ) AS x(signature,body_md5)
 LOOP
  IF NOT EXISTS(SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(current_function.signature)
   AND NOT p.prosecdef AND md5(replace(p.prosrc,chr(13),''))=current_function.body_md5)
  THEN RAISE EXCEPTION 'ABSENCE_CONTRACT_ROLLBACK_MISMATCH %',current_function.signature; END IF;
 END LOOP;
END
$absence_rollback$;
DROP FUNCTION public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb),
 public.p6one_hr_decide_absence(uuid,timestamptz,text,text);
DO $change$
DECLARE
 expected record;
 routine regprocedure;
 definition text;
 body text;
 anchor constant text:=replace($anchor$
  -- NEXA_UNPAID_BALANCE_EXCEPTION: the only synthetic unpaid booking at this scope.
  IF TG_OP IN ('INSERT','UPDATE') AND NEW.id='da8206a6-b267-4837-b309-7d3bbfd271f7'
     AND NEW.organization_id='d3600000-0000-4000-8002-000000000000'
     AND NEW.employee_id='0196edd0-6c0e-47e2-9cb9-8ff494f9b806'
     AND NEW.start_date=DATE '2027-03-03' AND NEW.end_date=DATE '2027-03-03'
     AND NEW.balance_id IS NULL
     AND EXISTS(SELECT 1 FROM public.hr_absence_types t WHERE t.id=NEW.absence_type_id
       AND t.organization_id=NEW.organization_id AND t.code='SANS_SOLDE' AND t.is_paid=false)
  THEN RETURN NEW; END IF;
$anchor$,chr(13),'');
 guard constant text:=replace($guard$
  -- An unpaid operational absence with no linked or existing entitlement cannot affect balances.
  -- Both transition states matter. Unknown, paid, statutory and linked cases keep the original action.
  IF TG_OP IN ('INSERT','UPDATE','DELETE') AND NOT EXISTS (
   SELECT FROM unnest(CASE TG_OP
    WHEN 'INSERT' THEN ARRAY[NEW::public.hr_absence_requests]
    WHEN 'DELETE' THEN ARRAY[OLD::public.hr_absence_requests]
    ELSE ARRAY[OLD::public.hr_absence_requests,NEW::public.hr_absence_requests]
   END) AS changed
   WHERE changed.balance_id IS NOT NULL OR NOT EXISTS (
    SELECT FROM public.hr_absence_types t
    WHERE t.id=changed.absence_type_id AND t.organization_id=changed.organization_id
      AND changed.employee_id IS NOT NULL AND t.is_active IS TRUE AND t.is_paid IS FALSE
      AND t.category IN ('other','unpaid_leave')
      AND t.code NOT IN ('CP','RTT_EMPLOYE','RTT_EMPLOYEUR')
      AND NOT EXISTS(SELECT FROM public.hr_absence_balances b
       WHERE b.organization_id=changed.organization_id AND b.employee_id=changed.employee_id
         AND b.absence_type_id=changed.absence_type_id)
   )
  ) THEN RETURN coalesce(NEW,OLD); END IF;
$guard$,chr(13),'');
 current_fragment text;
 replacement text;
 original_body text;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
  ('public.hr_absence_recalculate_balances_trigger_v5_8()','c162bdd98b43077b639026f94de845eb'),
  ('public.sync_hr_absence_request_balance()','546ca48bc70dd67bb13babe51cb8c20c')
 ) AS p(signature,digest)
 LOOP
  routine:=to_regprocedure(expected.signature);
  SELECT replace(prosrc,chr(13),'') INTO body FROM pg_proc WHERE oid=routine;
  IF routine IS NULL OR body IS NULL THEN RAISE EXCEPTION 'ABSENCE_BALANCE_ROUTINE_MISSING %',expected.signature; END IF;
  current_fragment:=anchor||guard;
  replacement:=anchor;
  original_body:=replace(body,current_fragment,replacement);
  IF md5(original_body) IS DISTINCT FROM expected.digest
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_DEFINITION_MISMATCH %',expected.signature; END IF;

  
  
  IF cardinality(string_to_array(body,current_fragment)) IS DISTINCT FROM 2
   
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_PATCH_BOUNDARY_MISMATCH %',expected.signature; END IF;
  definition:=replace(pg_get_functiondef(routine),chr(13),'');
  EXECUTE replace(definition,current_fragment,replacement);
  SELECT replace(prosrc,chr(13),'') INTO body FROM pg_proc WHERE oid=routine;
  IF md5(body) IS DISTINCT FROM expected.digest
   OR strpos(body,guard)>0
  THEN RAISE EXCEPTION 'ABSENCE_BALANCE_PATCH_POSTCHECK_FAILED %',expected.signature; END IF;
 END LOOP;
END
$change$;
NOTIFY pgrst,'reload schema';
COMMIT;
