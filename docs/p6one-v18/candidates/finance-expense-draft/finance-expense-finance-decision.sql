BEGIN;
DO $precondition$
BEGIN
 IF md5(pg_get_functiondef('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)'::regprocedure))
    IS DISTINCT FROM '5421dbc46080f2a35abb9c9f23db3c4f'
  OR md5(pg_get_functiondef('public.p6one_finance_expense_workflow_list(uuid,date,uuid)'::regprocedure))
    IS DISTINCT FROM '159b9b51f73240108435617ef4a8f8d7'
  OR to_regclass('p6one_finance_expense.line_evidence') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_FINANCE_DECISION_PRECONDITION'; END IF;
END
$precondition$;

CREATE FUNCTION p6one_finance_expense.workflow_finance_allowed(
 p_tenant uuid,p_employee uuid,p_actor uuid,p_author uuid,p_author_user uuid,p_current_manager uuid,p_manager_approver uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $authority$
 SELECT p_employee IS NOT NULL AND p_actor IS NOT NULL AND p_author_user IS NOT NULL
   AND p_employee IS DISTINCT FROM p_author AND p_actor IS DISTINCT FROM p_author_user
   AND p_employee IS DISTINCT FROM p_current_manager AND p_manager_approver IS NOT NULL
   AND p_employee IS DISTINCT FROM p_manager_approver
   AND EXISTS (SELECT FROM public.hr_employees m WHERE m.organization_id=p_tenant AND m.id=p_manager_approver
     AND m.user_id IS NOT NULL AND m.user_id IS DISTINCT FROM p_actor AND m.user_id IS DISTINCT FROM p_author_user)
   AND NOT EXISTS (SELECT FROM public.hr_employees m WHERE m.organization_id=p_tenant AND m.id=p_current_manager AND m.user_id=p_actor)
   AND p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE
   AND p6one_finance_expense.allowed(p_tenant,'VALIDATE') IS TRUE
$authority$;
REVOKE ALL ON FUNCTION p6one_finance_expense.workflow_finance_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_expense.workflow_finance_proof(p_tenant uuid,p_report uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $evidence$
 SELECT EXISTS (SELECT FROM public.finance_expense_items i WHERE i.organization_id=p_tenant
   AND i.report_id=p_report AND i.archived_at IS NULL)
 AND NOT EXISTS (
  SELECT FROM public.finance_expense_items i
  WHERE i.organization_id=p_tenant AND i.report_id=p_report AND i.archived_at IS NULL
   AND (i.receipt_status IS DISTINCT FROM 'verified' OR NOT EXISTS (
     SELECT FROM p6one_finance_expense.line_evidence l
     JOIN public.platform_document_catalog d ON d.id=l.document_id AND d.organization_id=l.organization_id
     JOIN public.document_versions v ON v.id=l.version_id AND v.organization_id=d.organization_id AND v.document_id=d.id
     JOIN storage.objects o ON o.bucket_id='p6one-demo360-private' AND o.id=l.object_id AND o.name=l.path
       AND o.updated_at=l.object_updated_at AND o.owner_id=l.reserved_by::text
     JOIN storage.buckets b ON b.id=o.bucket_id AND b.public IS FALSE
     JOIN public.canonical_audit_events audit ON audit.id=l.audit_id
       AND audit.organization_id=l.organization_id AND audit.actor_user_id=l.reviewed_by
       AND audit.action_key='finance.expense.evidence.approve' AND audit.target_type='finance_expense_item'
       AND audit.target_id=i.id AND audit.result='success'
     WHERE l.organization_id=p_tenant AND l.report_id=p_report AND l.line_id=i.id
       AND l.review_action='approve' AND l.reviewed_by<>l.reserved_by AND l.audit_id IS NOT NULL AND l.abandoned_at IS NULL
       AND d.module_key='finance' AND d.category='expense_receipt' AND d.source_reference=i.id::text
       AND d.status='approved' AND d.archived_at IS NULL
       AND v.status='ACTIVE' AND upper(v.classification)='INTERNAL'
       AND v.metadata->>'privateFileReference'='storage://p6one-demo360-private/'||l.path
       AND audit.metadata->>'reportId'=p_report::text AND audit.metadata->>'versionId'=l.version_id::text
       AND audit.metadata->>'objectId'=l.object_id::text
   )))
$evidence$;
REVOKE ALL ON FUNCTION p6one_finance_expense.workflow_finance_proof(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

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
 v_finance boolean;
 v_has_evidence boolean:=false;
 v_status_before text;
 v_decision_before jsonb;
 v_revised_lines jsonb;
 v_reason text:=nullif(btrim(p_comment),'');
 v_receipt p6one_finance_expense.workflow_receipts%ROWTYPE;
 v_payload jsonb;
 v_result jsonb;
 v_audit bigint;
 v_line_summary jsonb;
BEGIN
 IF p_tenant IS NULL OR p_report IS NULL OR p_action IS NULL OR p_action NOT IN ('get','submit','manager_approve','finance_approve','finance_reject','resume_correction')
    OR (p_action='finance_reject' AND v_reason IS NULL)
    OR (p_action='resume_correction' AND p_comment IS NOT NULL)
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
 v_finance:=p6one_finance_expense.workflow_finance_allowed(p_tenant,v_employee,v_actor,
   v_owner.id,v_owner.user_id,v_owner.manager_employee_id,v_report.manager_approved_by);
 IF (p_action IN ('submit','resume_correction') AND (NOT v_self OR p6one_finance_expense.allowed(p_tenant,'WRITE') IS NOT TRUE))
    OR (p_action='manager_approve' AND NOT v_manager)
    OR (p_action IN ('finance_approve','finance_reject') AND NOT v_finance)
    OR (p_action='get' AND NOT (v_self OR (v_manager AND v_report.status<>'draft')
      OR (v_finance AND v_report.status IN ('manager_approved','finance_approved','rejected','paid'))))
    OR p6one_finance_expense.project_visible(p_tenant,v_report.project_id) IS NOT TRUE
    OR EXISTS (SELECT FROM public.finance_expense_items i WHERE i.report_id=p_report AND i.archived_at IS NULL
      AND (i.organization_id IS DISTINCT FROM p_tenant OR p6one_finance_expense.project_visible(p_tenant,i.project_id) IS NOT TRUE))
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;

 IF v_finance AND p_action IN ('get','finance_approve') AND v_report.status='manager_approved' THEN
   v_has_evidence:=p6one_finance_expense.workflow_finance_proof(p_tenant,p_report);
 END IF;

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
      OR (p_action IN ('finance_approve','finance_reject') AND
        (v_report.status<>'manager_approved' OR v_report.manager_approved_at IS NULL OR v_report.manager_approved_by IS NULL
          OR v_report.submitted_at IS NULL OR v_report.paid_at IS NOT NULL))
      OR (p_action='resume_correction' AND (
        v_report.status<>'rejected' OR v_report.paid_at IS NOT NULL OR NOT EXISTS (
          SELECT FROM p6one_finance_expense.workflow_receipts r WHERE r.organization_id=p_tenant AND r.report_id=p_report
           AND r.payload->>'action'='finance_reject' AND (r.receipt->>'revision')::timestamptz IS NOT DISTINCT FROM v_report.updated_at
        )))
      OR v_report.updated_at IS DISTINCT FROM p_revision
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_CONFLICT' USING ERRCODE='PT409'; END IF;

   IF p_action='finance_approve' AND NOT v_has_evidence
   THEN RAISE EXCEPTION 'FINANCE_EXPENSE_EVIDENCE_REQUIRED' USING ERRCODE='PT409'; END IF;
   IF p_action IN ('submit','manager_approve','finance_approve') AND NOT EXISTS (
     SELECT FROM public.finance_expense_items i WHERE i.report_id=p_report AND i.organization_id=p_tenant AND i.archived_at IS NULL
     HAVING count(*)>0 AND coalesce(sum(i.amount_including_tax),0)=v_report.total_amount AND v_report.total_amount>0
       AND bool_and((i.expense_date>=v_report.expense_month AND i.expense_date<v_report.expense_month+interval '1 month'
         AND i.amount_including_tax>0 AND nullif(btrim(i.nature),'') IS NOT NULL
         AND i.currency='EUR' AND i.amount_eur=i.amount_including_tax) IS TRUE)
   ) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_INCOMPLETE' USING ERRCODE='PT409'; END IF;

   v_now:=clock_timestamp();
   v_status_before:=v_report.status;
   IF p_action='resume_correction' THEN
     v_decision_before:=jsonb_build_object('managerApprovedBy',v_report.manager_approved_by,
       'managerApprovedAt',v_report.manager_approved_at,'managerComment',v_report.manager_comment,
       'financeComment',v_report.finance_comment);
   END IF;
   IF p_action='submit' THEN
     UPDATE public.finance_expense_reports
     SET status='submitted',submitted_at=v_now,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   ELSIF p_action='manager_approve' THEN
     UPDATE public.finance_expense_reports
     SET status='manager_approved',manager_approved_at=v_now,manager_approved_by=v_employee,manager_comment=v_reason,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   ELSIF p_action='finance_approve' THEN
     UPDATE public.finance_expense_reports
     SET status='finance_approved',finance_approved_at=v_now,finance_approved_by=v_employee,
       approved_at=v_now,finance_comment=v_reason,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   ELSIF p_action='finance_reject' THEN
     UPDATE public.finance_expense_reports SET status='rejected',finance_comment=v_reason,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   ELSE
     -- Never edit an already reviewed line. The new draft carries forward its
     -- business fields, and previously attested lines remain auditable.
     WITH previous AS (
       UPDATE public.finance_expense_items i SET archived_at=v_now
       WHERE i.organization_id=p_tenant AND i.report_id=p_report AND i.archived_at IS NULL
       RETURNING i.*
     ), revisions AS MATERIALIZED (
       SELECT p.id AS previous_id,gen_random_uuid() AS new_id,to_jsonb(p) AS source FROM previous p
     ), copied AS (
       INSERT INTO public.finance_expense_items
       SELECT (jsonb_populate_record(NULL::public.finance_expense_items,r.source||jsonb_build_object(
        'id',r.new_id,'archived_at',NULL,'created_at',v_now,'updated_at',v_now,
        'receipt_number',NULL,'receipt_url',NULL,'receipt_status','missing',
        'is_compliant',NULL,'control_comment',NULL))).*
       FROM revisions r RETURNING id
     )
     SELECT coalesce(jsonb_agg(jsonb_build_object('previousLineId',r.previous_id,'newLineId',r.new_id)),'[]')
     INTO v_revised_lines FROM revisions r JOIN copied c ON c.id=r.new_id;
     UPDATE public.finance_expense_reports
     SET status='draft',submitted_at=NULL,manager_approved_by=NULL,manager_approved_at=NULL,
       manager_comment=NULL,finance_approved_by=NULL,finance_approved_at=NULL,approved_at=NULL,updated_at=v_now
     WHERE organization_id=p_tenant AND id=p_report RETURNING * INTO STRICT v_report;
   END IF;
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
   VALUES(v_actor,p_tenant,'finance.expense.'||p_action,'finance_expense_report',p_report,'success',
     jsonb_build_object('commandId',p_command,'month',v_report.expense_month,'status',v_report.status,'actorEmployeeId',v_employee,
       'amount',v_report.total_amount,'revision',v_report.updated_at,'previousStatus',v_status_before,
       'reason',v_reason,'previousDecision',v_decision_before,'revisedLines',v_revised_lines))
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
   'canManagerApprove',v_manager AND v_report.status='submitted',
   'canFinanceApprove',v_finance AND v_report.status='manager_approved' AND v_has_evidence,
   'canFinanceReject',v_finance AND v_report.status='manager_approved',
   'canResumeCorrection',v_self AND v_report.status='rejected' AND p6one_finance_expense.allowed(p_tenant,'WRITE') IS TRUE
     AND EXISTS (SELECT FROM p6one_finance_expense.workflow_receipts r WHERE r.organization_id=p_tenant AND r.report_id=p_report
       AND r.payload->>'action'='finance_reject' AND (r.receipt->>'revision')::timestamptz IS NOT DISTINCT FROM v_report.updated_at),
   'financeComment',v_report.finance_comment);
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
 v_has_finance_read boolean;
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
 v_has_finance_read:=p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE
   AND p6one_finance_expense.allowed(p_tenant,'VALIDATE') IS TRUE;
 IF NOT (v_has_own_read OR v_has_manager_read OR v_has_finance_read) THEN RAISE EXCEPTION 'FINANCE_EXPENSE_WORKFLOW_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.report_id),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT r.id AS report_id,r.report_number,r.status,r.total_amount,
     CASE WHEN r.employee_id=v_employee THEN 'own'
       WHEN v_has_manager_read AND e.manager_employee_id=v_employee THEN 'team' ELSE 'finance' END AS responsibility
   FROM public.finance_expense_reports r
   JOIN public.hr_employees e ON e.id=r.employee_id AND e.organization_id=r.organization_id
   WHERE r.organization_id=p_tenant AND r.expense_month=p_month AND r.archived_at IS NULL
     AND (p_before IS NULL OR r.id>p_before) AND r.status<>'draft'
     AND ((v_has_own_read AND r.employee_id=v_employee)
       OR (v_has_manager_read AND e.is_active AND e.user_id<>v_actor AND e.manager_employee_id=v_employee)
       OR (v_has_finance_read AND r.status IN ('manager_approved','finance_approved','rejected','paid') AND e.is_active
           AND p6one_finance_expense.workflow_finance_allowed(p_tenant,v_employee,v_actor,e.id,e.user_id,
               e.manager_employee_id,r.manager_approved_by)))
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
COMMIT;
