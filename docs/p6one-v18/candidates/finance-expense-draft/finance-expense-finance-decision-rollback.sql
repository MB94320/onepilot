BEGIN;
-- Restore the two workflow definitions without deleting decisions, line evidence or audit history.
CREATE OR REPLACE FUNCTION public.p6one_finance_expense_workflow(p_tenant uuid, p_report uuid, p_action text, p_command uuid DEFAULT NULL::uuid, p_revision timestamp with time zone DEFAULT NULL::timestamp with time zone, p_comment text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_now timestamptz;
 v_report public.finance_expense_reports%ROWTYPE;
 v_owner public.hr_employees%ROWTYPE;
 v_employee uuid;
 v_self boolean;
 v_manager boolean;
 v_reason text:=nullif(btrim(p_comment),'');
 v_receipt p6one_finance_expense.workflow_receipts%ROWTYPE;
 v_payload jsonb;
 v_result jsonb;
 v_audit bigint;
 v_line_summary jsonb;
BEGIN
 IF p_tenant IS NULL OR p_report IS NULL OR p_action IS NULL OR p_action NOT IN ('get','submit','manager_approve')
    OR char_length(v_reason)>1000 OR (p_revision IS NOT NULL AND NOT isfinite(p_revision))
    OR (p_action='get' AND (p_command IS NOT NULL OR p_revision IS NOT NULL OR p_comment IS NOT NULL))
    OR (p_action<>'get' AND (p_command IS NULL OR p_revision IS NULL))
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_INVALID' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
   OR public.is_organization_member(p_tenant) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='get' THEN
   SELECT * INTO v_report FROM public.finance_expense_reports
   WHERE organization_id=p_tenant AND id=p_report AND archived_at IS NULL;
 ELSE
   SELECT * INTO v_report FROM public.finance_expense_reports
   WHERE organization_id=p_tenant AND id=p_report AND archived_at IS NULL FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_owner FROM public.hr_employees
 WHERE organization_id=p_tenant AND id=v_report.employee_id AND is_active IS TRUE;
 IF NOT FOUND OR v_owner.user_id IS NULL THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;
 SELECT e.id INTO v_employee
 FROM public.hr_employees e JOIN public.organization_members m
   ON (m.organization_id,m.user_id)=(e.organization_id,e.user_id)
 WHERE e.organization_id=p_tenant AND e.id=public.current_hr_employee_id(p_tenant) AND e.user_id=v_actor AND e.is_active IS TRUE
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_employee IS NULL THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;

 v_self:=v_employee=v_owner.id AND v_owner.user_id=v_actor
   AND p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE;
 v_manager:=v_employee IS NOT DISTINCT FROM v_owner.manager_employee_id AND v_actor<>v_owner.user_id
   AND p6one_finance_expense.workflow_manager_allowed(p_tenant) IS TRUE;
 IF (p_action='submit' AND (NOT v_self OR p6one_finance_expense.allowed(p_tenant,'WRITE') IS NOT TRUE))
    OR (p_action='manager_approve' AND NOT v_manager)
    OR (p_action='get' AND NOT (v_self OR (v_manager AND v_report.status<>'draft')))
    OR p6one_finance_expense.project_visible(p_tenant,v_report.project_id) IS NOT TRUE
    OR EXISTS (SELECT FROM public.finance_expense_items i WHERE i.report_id=p_report AND i.archived_at IS NULL
      AND (i.organization_id IS DISTINCT FROM p_tenant OR p6one_finance_expense.project_visible(p_tenant,i.project_id) IS NOT TRUE))
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action<>'get' THEN
   v_payload:=jsonb_build_object('action',p_action,'revision',p_revision,'comment',v_reason);
   SELECT * INTO v_receipt FROM p6one_finance_expense.workflow_receipts
   WHERE organization_id=p_tenant AND report_id=p_report AND command_id=p_command;
   IF FOUND THEN
     IF v_receipt.actor_user_id IS DISTINCT FROM v_actor OR v_receipt.payload IS DISTINCT FROM v_payload
     THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_CONFLICT' USING ERRCODE='PT409'; END IF;
     RETURN v_receipt.receipt;
   END IF;
   IF (p_action='submit' AND v_report.status<>'draft')
      OR (p_action='manager_approve' AND (v_report.status<>'submitted' OR v_report.submitted_at IS NULL))
      OR v_report.updated_at IS DISTINCT FROM p_revision
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_CONFLICT' USING ERRCODE='PT409'; END IF;

   IF NOT EXISTS (
     SELECT FROM public.finance_expense_items i WHERE i.report_id=p_report AND i.organization_id=p_tenant AND i.archived_at IS NULL
     HAVING count(*)>0 AND coalesce(sum(i.amount_including_tax),0)=v_report.total_amount AND v_report.total_amount>0
       AND bool_and((i.expense_date>=v_report.expense_month AND i.expense_date<v_report.expense_month+interval '1 month'
         AND i.amount_including_tax>0 AND nullif(btrim(i.nature),'') IS NOT NULL
         AND i.currency='EUR' AND i.amount_eur=i.amount_including_tax) IS TRUE)
   ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_INCOMPLETE' USING ERRCODE='PT409'; END IF;

   v_now:=clock_timestamp();
   IF p_action='submit' THEN
     UPDATE public.finance_expense_reports
     SET status='submitted',submitted_at=v_now,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   ELSE
     UPDATE public.finance_expense_reports
     SET status='manager_approved',manager_approved_at=v_now,manager_approved_by=v_employee,manager_comment=v_reason,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   END IF;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(v_actor,p_tenant,'finance.expense.'||p_action,'finance_expense_report',p_report,'success',
     jsonb_build_object('commandId',p_command,'month',v_report.expense_month,'status',v_report.status,'actorEmployeeId',v_employee,
       'amount',v_report.total_amount,'revision',v_report.updated_at))
   RETURNING id INTO v_audit;
 ELSE
   SELECT audit_id INTO v_audit FROM p6one_finance_expense.workflow_receipts
   WHERE organization_id=p_tenant AND report_id=p_report ORDER BY audit_id DESC LIMIT 1;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'date',i.expense_date,'nature',i.nature,
   'justification',i.justification,'gross',i.amount_including_tax,'receiptStatus',i.receipt_status)
   ORDER BY i.expense_date,i.id),'[]'::jsonb) INTO v_line_summary
 FROM public.finance_expense_items i
 WHERE i.report_id=p_report AND i.organization_id=p_tenant AND i.archived_at IS NULL;
 v_result:=jsonb_build_object('organizationId',p_tenant,'reportId',p_report,'reportNumber',v_report.report_number,
   'month',v_report.expense_month,'status',v_report.status,'revision',v_report.updated_at,'auditId',v_audit::text,
   'lineSummary',v_line_summary,
   'submittedAt',v_report.submitted_at,'managerApprovedAt',v_report.manager_approved_at,
   'canSubmit',v_self AND v_report.status='draft' AND p6one_finance_expense.allowed(p_tenant,'WRITE') IS TRUE,
   'canManagerApprove',v_manager AND v_report.status='submitted');
 IF p_action<>'get' THEN
   INSERT INTO p6one_finance_expense.workflow_receipts(organization_id,report_id,command_id,actor_user_id,audit_id,payload,receipt)
   VALUES(p_tenant,p_report,p_command,v_actor,v_audit,v_payload,v_result);
 END IF;
 RETURN v_result;
END
$function$

;

CREATE OR REPLACE FUNCTION public.p6one_finance_expense_workflow_list(p_tenant uuid, p_month date, p_before uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_has_own_read boolean;
 v_has_manager_read boolean;
 v_rows jsonb;
BEGIN
 IF p_tenant IS NULL OR p_month IS NULL OR NOT isfinite(p_month) OR extract(day FROM p_month)<>1
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_INVALID' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
   OR public.is_organization_member(p_tenant) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;
 SELECT e.id INTO v_employee
 FROM public.hr_employees e JOIN public.organization_members m
   ON (m.organization_id,m.user_id)=(e.organization_id,e.user_id)
 WHERE e.organization_id=p_tenant AND e.id=public.current_hr_employee_id(p_tenant) AND e.user_id=v_actor AND e.is_active IS TRUE
   AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_employee IS NULL THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;
 v_has_own_read:=p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE;
 v_has_manager_read:=p6one_finance_expense.workflow_manager_allowed(p_tenant) IS TRUE;
 IF NOT (v_has_own_read OR v_has_manager_read) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.report_id),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT r.id AS report_id,r.report_number,r.status,r.total_amount,
     CASE WHEN r.employee_id=v_employee THEN 'own' ELSE 'team' END AS responsibility
   FROM public.finance_expense_reports r
   JOIN public.hr_employees e ON e.id=r.employee_id AND e.organization_id=r.organization_id
   WHERE r.organization_id=p_tenant AND r.expense_month=p_month AND r.archived_at IS NULL
     AND (p_before IS NULL OR r.id>p_before) AND r.status<>'draft'
     AND ((v_has_own_read AND r.employee_id=v_employee)
       OR (v_has_manager_read AND e.is_active AND e.user_id<>v_actor AND e.manager_employee_id=v_employee))
     AND p6one_finance_expense.project_visible(p_tenant,r.project_id) IS TRUE
     AND NOT EXISTS (SELECT FROM public.finance_expense_items i WHERE i.report_id=r.id AND i.archived_at IS NULL
       AND (i.organization_id IS DISTINCT FROM p_tenant OR p6one_finance_expense.project_visible(p_tenant,i.project_id) IS NOT TRUE))
   ORDER BY r.id LIMIT 26
 ) row;
 RETURN jsonb_build_object('organizationId',p_tenant,'month',p_month,
   'rows',CASE WHEN jsonb_array_length(v_rows)>25 THEN v_rows-25 ELSE v_rows END,
   'next',CASE WHEN jsonb_array_length(v_rows)>25 THEN v_rows#>>'{24,report_id}' END);
END
$function$

;
DROP FUNCTION IF EXISTS p6one_finance_expense.workflow_finance_proof(uuid,uuid);
DROP FUNCTION IF EXISTS p6one_finance_expense.workflow_finance_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid);
COMMIT;
