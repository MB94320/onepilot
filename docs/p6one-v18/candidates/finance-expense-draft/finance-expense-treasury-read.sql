-- Project-period cash totals have no reimbursement keys. Expose attested
-- reimbursements as their own dated projection; never update or sum periods.
BEGIN;
DO $precondition$
BEGIN
 IF to_regprocedure('public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)') IS NULL
  OR to_regprocedure('p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_finance_expense.project_visible(uuid,uuid)') IS NULL
  OR to_regclass('p6one_finance_expense.workflow_receipts') IS NULL
  OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.finance_expense_reports'::regclass)
 THEN RAISE EXCEPTION 'FINANCE_TREASURY_REIMBURSEMENT_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION public.p6one_finance_treasury_reimbursements(p_tenant uuid,p_from date,p_until date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off SET timezone='UTC' AS $treasury$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_rows jsonb;
BEGIN
 IF p_tenant IS NULL OR p_from IS NULL OR p_until IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_until)
   OR p_until-p_from NOT BETWEEN 1 AND 366
 THEN RAISE EXCEPTION 'FINANCE_TREASURY_REIMBURSEMENT_INVALID' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
   OR public.is_organization_member(p_tenant) IS NOT TRUE OR p6one_finance_expense.allowed(p_tenant,'READ') IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','WRITE','tenant',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_TREASURY_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT e.id INTO v_employee
 FROM public.hr_employees e JOIN public.organization_members m ON (m.organization_id,m.user_id)=(e.organization_id,e.user_id)
 WHERE e.organization_id=p_tenant AND e.user_id=v_actor AND e.id=public.current_hr_employee_id(p_tenant)
   AND e.is_active IS TRUE AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_employee IS NULL THEN RAISE EXCEPTION 'FINANCE_TREASURY_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(jsonb_build_object('id',row.id,'reference',row.report_number,'paidOn',row.paid_on,
   'amountCents',row.amount_cents::text,'currency','EUR','auditId',row.audit_id::text,
   'evidenceAuditId',row.evidence_audit_id::text) ORDER BY row.paid_on DESC,row.id),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT r.id,r.report_number,r.paid_at::date AS paid_on,(r.reimbursable_amount*100)::bigint AS amount_cents,
    proof.audit_id,proof.evidence_audit_id
   FROM public.finance_expense_reports r
   JOIN public.hr_employees owner ON owner.organization_id=r.organization_id AND owner.id=r.employee_id AND owner.is_active
   JOIN LATERAL (
     SELECT a.id AS audit_id,e.id AS evidence_audit_id
     FROM p6one_finance_expense.workflow_receipts w
     JOIN public.canonical_audit_events a ON a.id=w.audit_id AND a.organization_id=w.organization_id
       AND a.target_id=w.report_id AND a.actor_user_id=w.actor_user_id
       AND a.action_key='finance.expense.record_reimbursement' AND a.target_type='finance_expense_report' AND a.result='success'
     JOIN public.canonical_audit_events e ON e.id=CASE WHEN a.metadata->>'evidenceAuditId'~'^[0-9]{1,18}$'
       THEN (a.metadata->>'evidenceAuditId')::bigint END
       AND e.organization_id=a.organization_id AND e.target_id=a.target_id
       AND e.action_key='finance.expense.reimbursement.evidence.approve' AND e.target_type=a.target_type AND e.result='success'
       AND e.metadata->>'versionId'=a.metadata->>'evidenceVersionId' AND e.metadata->>'objectId'=a.metadata->>'objectId'
     JOIN public.canonical_audit_events f ON f.id=CASE WHEN a.metadata->>'financeAuditId'~'^[0-9]{1,18}$'
       THEN (a.metadata->>'financeAuditId')::bigint END
       AND f.organization_id=a.organization_id AND f.target_id=a.target_id
       AND f.action_key='finance.expense.finance_approve' AND f.target_type=a.target_type AND f.result='success'
       AND f.metadata->>'actorEmployeeId'=r.finance_approved_by::text
     WHERE w.organization_id=r.organization_id AND w.report_id=r.id AND w.payload->>'action'='record_reimbursement'
       AND w.receipt->>'status'='paid' AND w.receipt->>'auditId'=a.id::text
       AND w.receipt->>'organizationId'=r.organization_id::text AND w.receipt->>'reportId'=r.id::text
       AND w.receipt->>'paidOn'=r.paid_at::date::text AND a.metadata->>'paidOn'=r.paid_at::date::text
       AND w.receipt->'amount'=to_jsonb(r.reimbursable_amount) AND a.metadata->'amount'=w.receipt->'amount'
       AND w.receipt->>'currency'='EUR' AND a.metadata->>'currency'='EUR'
     ORDER BY a.id DESC LIMIT 1
   ) proof ON true
   WHERE r.organization_id=p_tenant AND r.archived_at IS NULL AND r.status='paid'
     AND r.paid_at>=p_from::timestamptz AND r.paid_at<p_until::timestamptz
     AND r.reimbursable_amount>0 AND r.reimbursable_amount<=999999999.99
     AND trunc(r.reimbursable_amount,2)=r.reimbursable_amount
     AND p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,
       owner.id,owner.user_id,owner.manager_employee_id,r.manager_approved_by) IS TRUE
     AND p6one_finance_expense.project_visible(p_tenant,r.project_id) IS TRUE
     AND NOT EXISTS(SELECT FROM public.finance_expense_items i WHERE i.report_id=r.id AND i.archived_at IS NULL
       AND (i.organization_id IS DISTINCT FROM p_tenant OR p6one_finance_expense.project_visible(p_tenant,i.project_id) IS NOT TRUE))
   ORDER BY r.paid_at DESC,r.id LIMIT 1001
 ) row;
 IF jsonb_array_length(v_rows)>1000
 THEN RAISE EXCEPTION 'FINANCE_TREASURY_REIMBURSEMENT_LIMIT' USING ERRCODE='54000'; END IF;
 RETURN jsonb_build_object('organizationId',p_tenant,'from',p_from,'until',p_until,'rows',v_rows);
END
$treasury$;
REVOKE ALL ON FUNCTION public.p6one_finance_treasury_reimbursements(uuid,date,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_treasury_reimbursements(uuid,date,date) TO authenticated;
COMMIT;