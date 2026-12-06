BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF EXISTS (SELECT FROM (VALUES
   ('p6one_hr_absence_access_private.context(uuid)','612e3d7a73ad8a48643f92296052d35b'),
   ('p6one_hr_absence_access_private.operate(uuid,uuid,timestamp with time zone,text,jsonb,text)','3a965b920e823dc2b7489dec1bc23c89'),
   ('p6one_hr_absence_access_private.register(uuid,date,date)','0174641fa3a0dfb35218c5c657551e6f'),
   ('public.validate_hr_absence_status_transition()','6d98f39e65b88aa26685df2e480d413f')
 ) AS expected(signature,digest) WHERE NOT EXISTS(
  SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(expected.signature)
    AND p.prosecdef=(expected.signature LIKE '%register(%' OR expected.signature LIKE '%operate(%')
    AND p.proowner='postgres'::regrole
    AND md5(replace(p.prosrc,chr(13),''))=expected.digest
 ))
 THEN RAISE EXCEPTION 'SIRH_ABSENCE_TENANT_SCOPE_ROUTINE_MISMATCH'; END IF;
END
$precondition$;
CREATE OR REPLACE FUNCTION p6one_hr_absence_access_private.context(p_tenant uuid)
 RETURNS TABLE(actor uuid, own_employee uuid, team_reader boolean, hr_reader boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE role_key text;
BEGIN
 actor:=auth.uid();
 IF p_tenant IS NULL OR actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR public.p6one_authorize(p_tenant,'resources','READ','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 role_key:=public.current_organization_role(p_tenant);
 IF role_key IS NULL OR role_key NOT IN ('tenant_owner','tenant_admin','manager','member')
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 own_employee:=public.current_hr_employee_id(p_tenant);
 team_reader:=role_key='manager';
 hr_reader:=role_key IN ('tenant_owner','tenant_admin')
  AND public.p6one_authorize(p_tenant,'resources','ADMIN','tenant',NULL) IS TRUE
  AND public.p6one_authorize(p_tenant,'resources','READ','reporting',p_tenant) IS TRUE;
 IF own_employee IS NULL AND NOT hr_reader
 THEN RAISE EXCEPTION 'RH_ABSENCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 RETURN NEXT;
END
$function$;

CREATE OR REPLACE FUNCTION p6one_hr_absence_access_private.operate(p_tenant uuid, p_request uuid, p_expected_updated_at timestamp with time zone, p_action text, p_values jsonb, p_comment text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE scope record; subject public.hr_employees; item public.hr_absence_requests; kind public.hr_absence_types;
 is_self boolean; is_manager boolean; can_validate boolean; can_approve boolean; payload jsonb;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_tenant);
 IF p_request IS NULL OR public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS NOT TRUE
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
 can_validate:=public.p6one_authorize(p_tenant,'resources','VALIDATE','tenant',NULL) IS TRUE;
 can_approve:=public.p6one_authorize(p_tenant,'resources','APPROVE','tenant',NULL) IS TRUE;
 SELECT t.* INTO STRICT kind FROM public.hr_absence_types t WHERE t.organization_id=p_tenant AND t.id=item.absence_type_id;

 IF NOT (p_action=ANY(p6one_hr_absence_access_private.actions(item.status,item.is_archived,item.created_by,
   item.manager_reviewed_by,item.manager_reviewed_at,kind.requires_manager_approval,scope.actor,is_self,is_manager,
   scope.hr_reader,true,can_validate,can_approve)))
 THEN RAISE EXCEPTION 'RH_ABSENCE_DECISION_DENIED' USING ERRCODE='42501'; END IF;
 RETURN public.p6one_hr_decide_absence(p_request,p_expected_updated_at,p_action,btrim(p_comment));
END
$function$;

CREATE OR REPLACE FUNCTION p6one_hr_absence_access_private.register(p_tenant uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE scope record; people jsonb; requests jsonb; balances jsonb; types jsonb;
 writable boolean; validator boolean; final_approver boolean;
BEGIN
 SELECT * INTO scope FROM p6one_hr_absence_access_private.context(p_tenant);
 IF p_from IS NOT NULL AND p_to IS NOT NULL AND p6one_hr_absence_access_private.interval_ok(p_from,p_to) IS NOT TRUE
 THEN RAISE EXCEPTION 'RH_ABSENCE_PERIOD_INVALID' USING ERRCODE='22023'; END IF;

 writable:=public.p6one_authorize(p_tenant,'resources','WRITE','tenant',NULL) IS TRUE;
 validator:=public.p6one_authorize(p_tenant,'resources','VALIDATE','tenant',NULL) IS TRUE;
 final_approver:=public.p6one_authorize(p_tenant,'resources','APPROVE','tenant',NULL) IS TRUE;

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
$function$;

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
    and public.p6one_authorize(new.organization_id,'resources','APPROVE','tenant',NULL)
    and public.p6one_authorize(new.organization_id,'resources','ADMIN','tenant',NULL)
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

NOTIFY pgrst,'reload schema';
COMMIT;
