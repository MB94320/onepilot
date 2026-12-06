-- The private bank intake engine uses this target only for an attested outgoing transfer.
BEGIN;
DO $precondition$
BEGIN
 IF to_regprocedure('p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_finance_expense.workflow_finance_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_finance_expense.workflow_finance_proof(uuid,uuid)') IS NULL
 THEN RAISE EXCEPTION 'BANK_REIMBURSEMENT_TARGET_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION p6one_finance_period.bank_evidence_expense_target(p_tenant uuid,p_report uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog SET TimeZone='UTC'
AS $expense_target$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_note public.finance_expense_reports%ROWTYPE;
 v_owner public.hr_employees%ROWTYPE;
 v_approval bigint;
 v_readable boolean;
 v_can_deposit boolean;
 v_can_review boolean;
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  OR public.is_organization_member(p_tenant) IS NOT TRUE OR p6one_finance_expense.allowed(p_tenant,'READ') IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RETURN NULL; END IF;
 SELECT e.id INTO v_employee
 FROM public.hr_employees e JOIN public.organization_members m ON (m.organization_id,m.user_id)=(e.organization_id,e.user_id)
 WHERE e.organization_id=p_tenant AND e.user_id=v_actor AND e.id=public.current_hr_employee_id(p_tenant)
   AND e.is_active IS TRUE AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_employee IS NULL THEN RETURN NULL; END IF;

 SELECT * INTO v_note FROM public.finance_expense_reports r
 WHERE r.organization_id=p_tenant AND r.id=p_report AND r.archived_at IS NULL AND r.status IN ('finance_approved','paid');
 IF NOT FOUND OR v_note.finance_approved_at IS NULL OR v_note.finance_approved_by IS NULL
  OR NOT coalesce(v_note.reimbursable_amount>0 AND v_note.reimbursable_amount<=v_note.total_amount,false)
  OR p6one_finance_expense.project_visible(p_tenant,v_note.project_id) IS NOT TRUE
  OR EXISTS(SELECT FROM public.finance_expense_items i WHERE i.report_id=p_report AND i.archived_at IS NULL
    AND (i.organization_id IS DISTINCT FROM p_tenant OR p6one_finance_expense.project_visible(p_tenant,i.project_id) IS NOT TRUE))
  OR p6one_finance_expense.workflow_finance_proof(p_tenant,p_report) IS NOT TRUE
 THEN RETURN NULL; END IF;

 SELECT * INTO v_owner FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.id=v_note.employee_id AND e.is_active;
 IF NOT FOUND OR v_owner.user_id IS NULL THEN RETURN NULL; END IF;
 v_can_deposit:=p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,v_owner.id,v_owner.user_id,
   v_owner.manager_employee_id,v_note.manager_approved_by);
 v_can_review:=p6one_finance_expense.workflow_finance_allowed(p_tenant,v_employee,v_actor,v_owner.id,v_owner.user_id,
   v_owner.manager_employee_id,v_note.manager_approved_by);
 v_readable:=coalesce(v_can_deposit OR v_can_review,false);
 IF NOT v_readable THEN RETURN NULL; END IF;

 SELECT a.id INTO v_approval FROM p6one_finance_expense.workflow_receipts r
 JOIN public.canonical_audit_events a ON a.id=r.audit_id AND a.organization_id=r.organization_id
   AND a.target_id=r.report_id AND a.actor_user_id=r.actor_user_id
 JOIN public.hr_employees f ON f.organization_id=a.organization_id AND f.id=v_note.finance_approved_by AND f.user_id=a.actor_user_id
 WHERE r.organization_id=p_tenant AND r.report_id=p_report AND r.payload->>'action'='finance_approve'
   AND r.receipt->>'status'='finance_approved' AND a.action_key='finance.expense.finance_approve'
   AND a.target_type='finance_expense_report' AND a.result='success'
   AND a.metadata->>'actorEmployeeId'=v_note.finance_approved_by::text
   AND (a.metadata->>'amount')::numeric=v_note.total_amount
 ORDER BY a.id DESC LIMIT 1;
 IF v_approval IS NULL THEN RETURN NULL; END IF;

 RETURN jsonb_build_object('organizationId',p_tenant,'reportId',p_report,'reportNumber',v_note.report_number,
  'employeeId',v_note.employee_id,'financeAuditId',v_approval::text,'direction','out',
  'earliestDate',v_note.finance_approved_at::date,'amount',v_note.reimbursable_amount,'currency','EUR',
  'canDeposit',coalesce(v_can_deposit AND v_note.status='finance_approved' AND v_note.paid_at IS NULL
    AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL),false),
  'canReview',coalesce(v_can_review AND v_note.status='finance_approved' AND v_note.paid_at IS NULL
    AND public.p6one_authorize(p_tenant,'documents','APPROVE','tenant',NULL),false));
EXCEPTION WHEN insufficient_privilege THEN RETURN NULL;
END
$expense_target$;
REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_expense_target(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
