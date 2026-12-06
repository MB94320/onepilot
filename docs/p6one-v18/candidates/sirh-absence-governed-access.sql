-- P6ONE SIRH V11, accès durable au registre Absences, aux soldes et aux commandes.
-- Suite de sirh-absence-dated-calculation.sql. Les tables RH restent fermées à authenticated.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $precondition$
BEGIN
 IF to_regnamespace('p6one_hr_absence_access_private') IS NOT NULL
 OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR to_regprocedure('public.current_organization_role(uuid)') IS NULL
 OR to_regprocedure('public.current_hr_employee_id(uuid)') IS NULL
 OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
 OR to_regprocedure('public.p6one_hr_absence_register(uuid,date,date)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_absence_preview(uuid,uuid,date,date,text,text)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_absence_history(uuid,uuid)') IS NOT NULL
 OR to_regprocedure('public.p6one_hr_absence_operate(uuid,uuid,timestamptz,text,jsonb,text)') IS NOT NULL
 THEN RAISE EXCEPTION 'SIRH_ABSENCE_ACCESS_DEPENDENCY_MISMATCH'; END IF;

 IF EXISTS (SELECT FROM (VALUES
  ('public.calculate_hr_absence_amount(uuid,date,date,text,text)','44e3885a311779442953261edb360f25'),
  ('public.set_hr_absence_calculation()','160fb58308972a1609e57840d6487c9a'),
  ('public.validate_hr_absence_status_transition()','f0d9a5d0f6aac5b24e0b4362c13fdc5c'),
  ('public.p6one_hr_absence_boundary()','12c2bd20e75085b978cca8ddbe45849c'),
  ('public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb)','965d485da0e2d57a7c1714ff0fb24fb8'),
  ('public.p6one_hr_decide_absence(uuid,timestamptz,text,text)','63b49b49d40137bc62b83796e39096a4')
 ) exact(signature,digest) WHERE NOT EXISTS(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(exact.signature) AND p.prosecdef IS FALSE
  AND md5(replace(p.prosrc,chr(13),''))=exact.digest))
 THEN RAISE EXCEPTION 'SIRH_ABSENCE_ACCESS_ROUTINE_MISMATCH'; END IF;

 IF (SELECT count(*) FROM pg_class c WHERE c.oid IN (
   'public.hr_absence_requests'::regclass,'public.hr_absence_balances'::regclass,
   'public.hr_absence_approvals'::regclass,'public.hr_employee_contracts'::regclass
  ) AND c.relrowsecurity AND NOT c.relforcerowsecurity)<>4
 OR EXISTS(SELECT FROM pg_policy p WHERE p.polrelid IN (
   'public.hr_absence_requests'::regclass,'public.hr_absence_balances'::regclass,
   'public.hr_absence_approvals'::regclass,'public.hr_employee_contracts'::regclass
  ) AND (0=ANY(p.polroles) OR 'authenticated'::regrole::oid=ANY(p.polroles)))
 THEN RAISE EXCEPTION 'SIRH_ABSENCE_ACCESS_CLOSED_RLS_REQUIRED'; END IF;
END
$precondition$;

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

  if old.status = 'approved' and new.status = 'cancelled'
    and auth.jwt()->>'aal' = 'aal2'
    and p6one_session_read.require_active(true) is not null
    and public.current_organization_role(new.organization_id) in ('tenant_owner','tenant_admin')
    and public.p6one_authorize(new.organization_id,'resources','APPROVE',null,null)
    and public.p6one_authorize(new.organization_id,'resources','ADMIN',null,null)
    and public.p6one_authorize(new.organization_id,'resources','READ','reporting',new.organization_id)
  then
    return new;
  end if;

  raise exception
    'Transition de statut interdite : % vers %.',
    old.status,
    new.status;
end;
$function$;

CREATE SCHEMA p6one_hr_absence_access_private;
REVOKE ALL ON SCHEMA p6one_hr_absence_access_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_hr_absence_access_private TO authenticated;

CREATE FUNCTION p6one_hr_absence_access_private.context(p_tenant uuid)
RETURNS TABLE(actor uuid,own_employee uuid,team_reader boolean,hr_reader boolean)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE role_key text;
BEGIN
 actor:=auth.uid();
 IF p_tenant IS NULL OR actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_tenant,'resources','READ',NULL,NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 role_key:=public.current_organization_role(p_tenant);
 IF role_key IS NULL OR role_key NOT IN ('tenant_owner','tenant_admin','manager','member')
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 own_employee:=public.current_hr_employee_id(p_tenant);
 team_reader:=role_key='manager';
 hr_reader:=role_key IN ('tenant_owner','tenant_admin')
  AND public.p6one_authorize(p_tenant,'resources','ADMIN',NULL,NULL) IS TRUE
  AND public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant) IS TRUE;
 IF own_employee IS NULL AND NOT hr_reader
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 RETURN NEXT;
END
$fn$;

CREATE FUNCTION p6one_hr_absence_access_private.interval_ok(p_from date,p_to date) RETURNS boolean
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p_from IS NOT NULL AND p_to IS NOT NULL AND isfinite(p_from) AND isfinite(p_to)
 AND p_from>=DATE '1900-01-01' AND p_to<=DATE '9999-12-31'
 AND p_to>=p_from AND p_to-p_from<=3660
$fn$;

CREATE FUNCTION p6one_hr_absence_access_private.actions(
 status_key text, archived boolean, author uuid, approver uuid, manager_at timestamptz, manager_required boolean,
 actor uuid, own_request boolean, direct_manager boolean, hr_scope boolean, writable boolean, validator boolean, final_approver boolean
) RETURNS text[] LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT CASE WHEN NOT writable THEN ARRAY[]::text[] ELSE array_remove(ARRAY[
  CASE WHEN direct_manager AND NOT own_request AND author IS DISTINCT FROM actor AND validator AND NOT archived AND status_key='submitted'
    THEN 'manager_approve' END,
  CASE WHEN hr_scope AND NOT own_request AND final_approver AND NOT archived AND status_key='manager_approved'
    AND author IS DISTINCT FROM actor AND (NOT manager_required OR manager_at IS NOT NULL AND approver IS NOT NULL AND approver<>actor)
    THEN 'hr_approve' END,
  CASE WHEN NOT own_request AND validator AND NOT archived
    AND (hr_scope AND status_key IN('submitted','manager_approved') OR direct_manager AND status_key='submitted') THEN 'reject' END,
  CASE WHEN NOT archived AND (own_request AND status_key IN('draft','submitted','manager_approved')
    OR hr_scope AND final_approver AND status_key IN('draft','submitted','manager_approved','approved')) THEN 'cancel' END,
  CASE WHEN hr_scope AND final_approver AND NOT archived THEN 'archive' END,
  CASE WHEN hr_scope AND final_approver AND archived THEN 'restore' END,
  CASE WHEN (own_request OR hr_scope) AND NOT archived AND status_key='rejected' THEN 'reopen' END
 ],NULL) END
$fn$;

CREATE FUNCTION p6one_hr_absence_access_private.register(p_tenant uuid,p_from date,p_to date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE scope record; people jsonb; requests jsonb; balances jsonb; types jsonb;
 writable boolean; validator boolean; final_approver boolean;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_tenant);
 IF p_from IS NOT NULL AND p_to IS NOT NULL AND p6one_hr_absence_access_private.interval_ok(p_from,p_to) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ABSENCE_PERIOD_INVALID' USING ERRCODE='22023'; END IF;

 writable:=public.p6one_authorize(p_tenant,'resources','WRITE',NULL,NULL) IS TRUE;
 validator:=public.p6one_authorize(p_tenant,'resources','VALIDATE',NULL,NULL) IS TRUE;
 final_approver:=public.p6one_authorize(p_tenant,'resources','APPROVE',NULL,NULL) IS TRUE;

 -- Management operations need the employee's business identifier, not personal contact or compensation data.
 SELECT coalesce(jsonb_agg(to_jsonb(row)), '[]') INTO people
 FROM (SELECT e.id,e.employee_number,concat_ws(' ',e.first_name,e.last_name) AS full_name,
   (writable AND e.is_active AND (scope.hr_reader OR e.id IS NOT DISTINCT FROM scope.own_employee)) AS can_prepare
  FROM public.hr_employees e WHERE e.organization_id=p_tenant
   AND (scope.hr_reader OR e.id=scope.own_employee OR scope.team_reader AND e.manager_employee_id=scope.own_employee)
  ORDER BY e.id LIMIT 1001) row;

 -- Drafts and source documents remain private to the subject or authorized RH.
 SELECT coalesce(jsonb_agg(to_jsonb(row)), '[]') INTO requests
 FROM (SELECT r.id,r.organization_id,r.employee_id,concat_ws(' ',e.first_name,e.last_name) AS employee_name,
   e.employee_number,s.name AS site_name,d.name AS department_name,
   CASE WHEN m.id IS NOT NULL THEN concat_ws(' ',m.first_name,m.last_name) END AS manager_name,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN c.name END AS holiday_calendar_name,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.absence_type_id END AS absence_type_id,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN t.name END AS absence_type_name,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN t.unit END AS absence_unit,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.balance_id END AS balance_id,
   NOT (scope.hr_reader OR e.id IS NOT DISTINCT FROM scope.own_employee) AS private_details_redacted,
   r.manager_employee_id,r.start_date,r.end_date,r.start_period,r.end_period,r.status,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.requested_amount END AS requested_amount,
   r.is_archived,r.updated_at,
   p6one_hr_absence_access_private.actions(r.status,r.is_archived,r.created_by,r.manager_reviewed_by,r.manager_reviewed_at,
     t.requires_manager_approval,scope.actor,e.user_id IS NOT DISTINCT FROM scope.actor,
     scope.team_reader AND e.manager_employee_id=scope.own_employee,scope.hr_reader,writable,validator,final_approver) AS allowed_actions,
   r.manager_reviewed_at,r.approved_at,r.rejected_at,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.reason END AS reason,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.employee_comment END AS employee_comment,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee OR r.manager_reviewed_by=scope.actor
   THEN r.manager_comment END AS manager_comment,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee OR r.status='rejected' AND EXISTS(
     SELECT FROM public.hr_absence_approvals a WHERE a.organization_id=p_tenant AND a.request_id=r.id
      AND r.updated_by=scope.actor AND a.actor_user_id=scope.actor AND a.action='reject' AND a.comment IS NOT DISTINCT FROM r.hr_comment)
   THEN r.hr_comment END AS hr_comment,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.document_url END AS document_url,
   CASE WHEN scope.hr_reader OR e.id=scope.own_employee THEN r.document_name END AS document_name
  FROM public.hr_absence_requests r
  JOIN public.hr_employees e ON (e.organization_id,e.id)=(r.organization_id,r.employee_id)
  JOIN public.hr_absence_types t ON (t.organization_id,t.id)=(r.organization_id,r.absence_type_id)
  LEFT JOIN public.hr_employees m ON (m.organization_id,m.id)=(r.organization_id,r.manager_employee_id)
  LEFT JOIN public.hr_sites s ON (s.organization_id,s.id)=(e.organization_id,e.site_id)
  LEFT JOIN public.hr_departments d ON (d.organization_id,d.id)=(e.organization_id,e.department_id)
  LEFT JOIN public.hr_holiday_calendars c ON (c.organization_id,c.id)=(r.organization_id,r.holiday_calendar_id)
  WHERE r.organization_id=p_tenant AND (p_to IS NULL OR r.start_date<=p_to) AND (p_from IS NULL OR r.end_date>=p_from)
   AND (scope.hr_reader OR e.id=scope.own_employee
     OR scope.team_reader AND e.manager_employee_id=scope.own_employee AND r.status<>'draft')
  ORDER BY r.start_date DESC,r.id LIMIT 1001) row;

 SELECT coalesce(jsonb_agg(to_jsonb(row)), '[]') INTO balances
 FROM (SELECT b.id,b.employee_id,b.absence_type_id,b.period_start,b.period_end,b.annual_entitlement,
    b.opening_balance,b.carried_over_amount,b.accrued_amount,b.adjustment_amount,b.consumed_amount,b.pending_amount,b.calculated_at
   FROM public.hr_absence_balances b
   WHERE b.organization_id=p_tenant AND (p_to IS NULL OR b.period_start<=p_to) AND (p_from IS NULL OR b.period_end>=p_from)
    AND (scope.hr_reader OR b.employee_id=scope.own_employee)
   ORDER BY b.period_start DESC,b.id LIMIT 1001) row;

 SELECT coalesce(jsonb_agg(to_jsonb(row)), '[]') INTO types
 FROM (SELECT t.id,t.name,t.unit,t.requires_document,t.is_active
   FROM public.hr_absence_types t WHERE t.organization_id=p_tenant
    AND (scope.hr_reader OR t.is_visible_to_employee OR EXISTS(
      SELECT FROM jsonb_array_elements(requests) visible WHERE visible->>'absence_type_id'=t.id::text))
   ORDER BY t.id LIMIT 1001) row;

 IF greatest(jsonb_array_length(people),jsonb_array_length(requests),jsonb_array_length(balances),jsonb_array_length(types))>1000
 THEN RAISE EXCEPTION 'RH_ABSENCE_REGISTER_INCOMPLETE' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('organizationId',p_tenant,'employees',people,'requests',requests,'balances',balances,'types',types);
END
$fn$;

CREATE FUNCTION p6one_hr_absence_access_private.preview(p_tenant uuid,p_employee uuid,p_from date,p_to date,p_first text,p_last text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE scope record; measured record;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_tenant);
 IF NOT EXISTS(SELECT FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.id=p_employee
   AND (scope.hr_reader OR e.id=scope.own_employee))
 THEN RAISE EXCEPTION 'RH_ABSENCE_REFERENCE_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_hr_absence_access_private.interval_ok(p_from,p_to) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ABSENCE_PERIOD_INVALID' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT measured FROM public.calculate_hr_absence_amount(p_employee,p_from,p_to,p_first,p_last);
 RETURN jsonb_build_object('requested_amount',measured.requested_amount,'calculation_details',
  jsonb_build_object('hours',measured.calculation_details->'hours','method',measured.calculation_details->'method'));
END
$fn$;

CREATE FUNCTION p6one_hr_absence_access_private.history(p_tenant uuid,p_request uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE scope record; entries jsonb;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_tenant);
 IF NOT EXISTS(SELECT FROM public.hr_absence_requests r JOIN public.hr_employees e
   ON (e.organization_id,e.id)=(r.organization_id,r.employee_id)
   WHERE r.organization_id=p_tenant AND r.id=p_request AND
   (scope.hr_reader OR e.id=scope.own_employee OR scope.team_reader AND e.manager_employee_id=scope.own_employee AND r.status<>'draft'))
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(row)), '[]') INTO entries
 FROM (SELECT a.id,a.action,a.previous_status,a.next_status,a.actor_role,a.created_at
   FROM public.hr_absence_approvals a WHERE a.organization_id=p_tenant AND a.request_id=p_request
   ORDER BY a.created_at DESC,a.id LIMIT 30) row;
 RETURN entries;
END
$fn$;

CREATE FUNCTION p6one_hr_absence_access_private.operate(
 p_tenant uuid,p_request uuid,p_expected_updated_at timestamptz,p_action text,p_values jsonb,p_comment text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $fn$
DECLARE scope record; subject public.hr_employees; item public.hr_absence_requests; kind public.hr_absence_types;
 is_self boolean; is_manager boolean; can_validate boolean; can_approve boolean; payload jsonb;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_tenant);
 IF p_request IS NULL OR public.p6one_authorize(p_tenant,'resources','WRITE',NULL,NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ABSENCE_WRITE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='save' THEN
  IF jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR p_comment IS NOT NULL
    OR coalesce(p_values->>'status','draft') NOT IN ('draft','submitted')
  THEN RAISE EXCEPTION 'RH_ABSENCE_FIELDS_INVALID' USING ERRCODE='22023'; END IF;
  SELECT e.* INTO subject FROM public.hr_employees e WHERE e.organization_id=p_tenant
   AND e.id=(p_values->>'employee_id')::uuid AND e.is_active
   AND (scope.hr_reader OR e.id=scope.own_employee) FOR SHARE;
  IF NOT FOUND OR NOT EXISTS(SELECT FROM public.hr_absence_types t WHERE t.organization_id=p_tenant
   AND t.id=(p_values->>'absence_type_id')::uuid AND t.is_active AND (scope.hr_reader OR t.is_visible_to_employee))
  THEN RAISE EXCEPTION 'RH_ABSENCE_REFERENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF p6one_hr_absence_access_private.interval_ok((p_values->>'start_date')::date,(p_values->>'end_date')::date) IS NOT TRUE
  THEN RAISE EXCEPTION 'RH_ABSENCE_PERIOD_INVALID' USING ERRCODE='22023'; END IF;
  IF date_trunc('year',(p_values->>'start_date')::date)<>date_trunc('year',(p_values->>'end_date')::date)
  THEN RAISE EXCEPTION 'RH_ABSENCE_CROSS_YEAR_SPLIT_REQUIRED' USING ERRCODE='22023'; END IF;
  IF p_values->>'balance_id' IS NOT NULL AND NOT EXISTS(SELECT FROM public.hr_absence_balances b
    WHERE b.organization_id=p_tenant AND b.id=(p_values->>'balance_id')::uuid AND b.employee_id=subject.id
    AND b.absence_type_id=(p_values->>'absence_type_id')::uuid
    AND b.period_start<=(p_values->>'start_date')::date AND b.period_end>=(p_values->>'end_date')::date)
  THEN RAISE EXCEPTION 'RH_ABSENCE_REFERENCE_DENIED' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT FROM public.hr_absence_requests r WHERE r.organization_id=p_tenant
      AND r.id=p_request AND (r.is_archived OR r.employee_id<>subject.id))
  THEN RAISE EXCEPTION 'RH_ABSENCE_WRITE_DENIED' USING ERRCODE='42501'; END IF;
  payload:=p_values||jsonb_build_object('employee_id',subject.id,'manager_employee_id',subject.manager_employee_id);
  RETURN public.p6one_hr_save_absence(p_tenant,p_request,p_expected_updated_at,payload);
 END IF;

 IF p_values IS NOT NULL OR p_expected_updated_at IS NULL OR nullif(btrim(p_comment),'') IS NULL OR char_length(p_comment)>2000
  OR p_action IS NULL OR p_action NOT IN('manager_approve','hr_approve','reject','cancel','archive','restore','reopen')
 THEN RAISE EXCEPTION 'RH_ABSENCE_ACTION_INVALID' USING ERRCODE='22023'; END IF;

 SELECT r.*
 INTO item
 FROM public.hr_absence_requests r JOIN public.hr_employees e ON (e.organization_id,e.id)=(r.organization_id,r.employee_id)
 WHERE r.organization_id=p_tenant AND r.id=p_request
   AND (scope.hr_reader OR e.id=scope.own_employee
     OR scope.team_reader AND e.manager_employee_id=scope.own_employee AND r.status<>'draft')
 FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'RH_ABSENCE_DECISION_DENIED' USING ERRCODE='42501'; END IF;

 SELECT e.* INTO STRICT subject FROM public.hr_employees e
 WHERE e.organization_id=p_tenant AND e.id=item.employee_id FOR SHARE;
 is_self:=subject.user_id IS NOT DISTINCT FROM scope.actor;
 is_manager:=scope.team_reader AND subject.manager_employee_id=scope.own_employee;
 can_validate:=public.p6one_authorize(p_tenant,'resources','VALIDATE',NULL,NULL) IS TRUE;
 can_approve:=public.p6one_authorize(p_tenant,'resources','APPROVE',NULL,NULL) IS TRUE;
 SELECT t.* INTO STRICT kind FROM public.hr_absence_types t WHERE t.organization_id=p_tenant AND t.id=item.absence_type_id;

 IF NOT (p_action=ANY(p6one_hr_absence_access_private.actions(item.status,item.is_archived,item.created_by,
   item.manager_reviewed_by,item.manager_reviewed_at,kind.requires_manager_approval,scope.actor,is_self,is_manager,
   scope.hr_reader,true,can_validate,can_approve)))
 THEN RAISE EXCEPTION 'RH_ABSENCE_DECISION_DENIED' USING ERRCODE='42501'; END IF;
 RETURN public.p6one_hr_decide_absence(p_request,p_expected_updated_at,p_action,btrim(p_comment));
END
$fn$;

CREATE FUNCTION public.p6one_hr_absence_register(p_organization_id uuid,p_from date,p_to date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_hr_absence_access_private.register($1,$2,$3)
$fn$;
CREATE FUNCTION public.p6one_hr_absence_preview(p_organization_id uuid,p_employee_id uuid,p_from date,p_to date,p_first text,p_last text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_hr_absence_access_private.preview($1,$2,$3,$4,$5,$6)
$fn$;
CREATE FUNCTION public.p6one_hr_absence_history(p_organization_id uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_hr_absence_access_private.history($1,$2)
$fn$;
CREATE FUNCTION public.p6one_hr_absence_operate(p_organization_id uuid,p_request_id uuid,p_expected_updated_at timestamptz,p_action text,p_values jsonb DEFAULT NULL,p_comment text DEFAULT NULL) RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_hr_absence_access_private.operate($1,$2,$3,$4,$5,$6)
$fn$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_hr_absence_access_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6one_hr_absence_register(uuid,date,date),public.p6one_hr_absence_preview(uuid,uuid,date,date,text,text),
  public.p6one_hr_absence_history(uuid,uuid),public.p6one_hr_absence_operate(uuid,uuid,timestamptz,text,jsonb,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_hr_absence_access_private.register(uuid,date,date),p6one_hr_absence_access_private.preview(uuid,uuid,date,date,text,text),
  p6one_hr_absence_access_private.history(uuid,uuid),p6one_hr_absence_access_private.operate(uuid,uuid,timestamptz,text,jsonb,text)
 TO authenticated;
GRANT EXECUTE ON FUNCTION public.p6one_hr_absence_register(uuid,date,date),public.p6one_hr_absence_preview(uuid,uuid,date,date,text,text),
  public.p6one_hr_absence_history(uuid,uuid),public.p6one_hr_absence_operate(uuid,uuid,timestamptz,text,jsonb,text)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
