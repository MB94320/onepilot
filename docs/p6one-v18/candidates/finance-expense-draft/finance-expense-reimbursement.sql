BEGIN;

DO $check$
BEGIN
 IF md5(pg_get_functiondef('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)'::regprocedure))
     IS DISTINCT FROM 'ea5000f5f307b3184663d025ef63ae67'
  OR to_regprocedure('p6one_finance_expense.workflow_finance_proof(uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_demo_ged.managed_version_path(uuid,uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_demo_ged.managed_version_veto(uuid,uuid,uuid)') IS NULL
  OR to_regprocedure('p6one_demo_ged.object_allowed(text,boolean)') IS NULL
  OR NOT EXISTS (SELECT FROM storage.buckets WHERE id='p6one-demo360-private' AND public IS FALSE)
  OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.finance_expense_reports'::regclass)
 THEN RAISE EXCEPTION 'FINANCE_EXPENSE_REIMBURSEMENT_PRECONDITIONS'; END IF;
END
$check$;

CREATE UNIQUE INDEX IF NOT EXISTS finance_expense_reimbursement_one_bank_reference
 ON p6one_finance_expense.workflow_receipts(organization_id,(payload->>'bankReference'))
 WHERE payload->>'action'='record_reimbursement';
CREATE UNIQUE INDEX IF NOT EXISTS finance_expense_reimbursement_one_attested_version
 ON p6one_finance_expense.workflow_receipts(organization_id,(payload->>'evidenceVersionId'))
 WHERE payload->>'action'='record_reimbursement';

-- Reports are updated only after an independently approved, already recorded private bank proof.
CREATE FUNCTION p6one_finance_expense.workflow_treasury_allowed(
 p_tenant uuid,p_employee uuid,p_actor uuid,p_author uuid,p_author_user uuid,p_current_manager uuid,p_manager_approver uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $authority$
 SELECT p_employee IS NOT NULL AND p_actor IS NOT NULL AND p_author_user IS NOT NULL
   AND p_employee IS DISTINCT FROM p_author AND p_actor IS DISTINCT FROM p_author_user
   AND p_employee IS DISTINCT FROM p_current_manager AND p_manager_approver IS NOT NULL
   AND p_employee IS DISTINCT FROM p_manager_approver
   AND NOT EXISTS (SELECT FROM public.hr_employees e WHERE e.organization_id=p_tenant
     AND e.id IN(p_current_manager,p_manager_approver) AND e.user_id=p_actor)
   AND p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','WRITE','tenant',NULL) IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL) IS TRUE
   AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS TRUE
$authority$;
REVOKE ALL ON FUNCTION p6one_finance_expense.workflow_treasury_allowed(uuid,uuid,uuid,uuid,uuid,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- Extend the current register only for approved or already reimbursed notes.
DO $workflow_delta$
DECLARE
 v_workflow text:=pg_get_functiondef('public.p6one_finance_expense_workflow(uuid,uuid,text,uuid,timestamptz,text)'::regprocedure);
 v_register text:=pg_get_functiondef('public.p6one_finance_expense_workflow_list(uuid,date,uuid)'::regprocedure);
BEGIN
 IF md5(v_workflow)<>'ea5000f5f307b3184663d025ef63ae67' OR md5(v_register)<>'852e1a45c172a9ed861ef3dd0f410003'
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_REGISTER_PREDECESSOR'; END IF;
 v_workflow:=replace(v_workflow,$before00$ v_finance boolean;$before00$,$after00$ v_finance boolean;
 v_treasury boolean;$after00$);
 v_workflow:=replace(v_workflow,$before01$ IF (p_action IN ('submit','resume_correction')$before01$,$after01$ v_treasury:=v_report.status IN ('finance_approved','paid')
   AND p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,
    v_owner.id,v_owner.user_id,v_owner.manager_employee_id,v_report.manager_approved_by);
 IF (p_action IN ('submit','resume_correction')$after01$);
 v_workflow:=replace(v_workflow,$before02$OR (v_finance AND v_report.status IN ('manager_approved','finance_approved','rejected','paid'))))$before02$,$after02$OR (v_finance AND v_report.status IN ('manager_approved','finance_approved','rejected','paid')) OR v_treasury))$after02$);
 v_register:=replace(v_register,$before10$ v_has_finance_read boolean;$before10$,$after10$ v_has_finance_read boolean;
 v_has_treasury_read boolean;$after10$);
 v_register:=replace(v_register,$before11$ IF NOT (v_has_own_read OR v_has_manager_read OR v_has_finance_read)$before11$,$after11$ v_has_treasury_read:=p6one_finance_expense.allowed(p_tenant,'READ') IS TRUE
    AND public.p6one_authorize(p_tenant,'finance','WRITE','tenant',NULL)
    AND public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL)
    AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL);
 IF NOT (v_has_own_read OR v_has_manager_read OR v_has_finance_read OR v_has_treasury_read)$after11$);
 v_register:=replace(v_register,$before12$WHEN v_has_manager_read AND e.manager_employee_id=v_employee THEN 'team' ELSE 'finance' END AS responsibility$before12$,$after12$WHEN v_has_manager_read AND e.manager_employee_id=v_employee THEN 'team'
       WHEN v_has_finance_read THEN 'finance' ELSE 'treasury' END AS responsibility$after12$);
 v_register:=replace(v_register,$before13$e.manager_employee_id,r.manager_approved_by)))
     AND p6one_finance_expense.project_visible$before13$,$after13$e.manager_employee_id,r.manager_approved_by))
       OR (v_has_treasury_read AND r.status IN ('finance_approved','paid') AND e.is_active
           AND p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,e.id,e.user_id,
               e.manager_employee_id,r.manager_approved_by)))
     AND p6one_finance_expense.project_visible$after13$);
 EXECUTE v_workflow;
 EXECUTE v_register;
END
$workflow_delta$;

-- No banking provider, payment instruction, external call or asynchronous side effect.
CREATE FUNCTION public.p6one_finance_expense_reimbursement(
 p_tenant uuid,p_report uuid,p_action text,p_reference text DEFAULT NULL,p_command uuid DEFAULT NULL,
 p_revision timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET TimeZone='UTC'
AS $reimbursement$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_note public.finance_expense_reports%ROWTYPE;
 v_owner public.hr_employees%ROWTYPE;
 v_reference text:=nullif(btrim(p_reference),'');
 v_receipt p6one_finance_expense.workflow_receipts%ROWTYPE;
 v_finance_audit bigint;
 v_candidate record;
 v_recorded_on date;
 v_cash boolean;
 v_proof_audit bigint;
 v_record_audit bigint;
 v_result jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('get','record') OR p_tenant IS NULL OR p_report IS NULL
  OR (p_action='get' AND num_nonnulls(p_reference,p_command,p_revision)<>0)
  OR (p_action='record' AND (v_reference IS NULL OR v_reference !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$'
    OR p_command IS NULL OR p_revision IS NULL OR NOT isfinite(p_revision)))
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_INVALID' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
  OR public.is_organization_member(p_tenant) IS NOT TRUE OR p6one_finance_expense.allowed(p_tenant,'READ') IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT e.id INTO v_employee
 FROM public.hr_employees e JOIN public.organization_members m
   ON (m.organization_id,m.user_id)=(e.organization_id,e.user_id)
 WHERE e.organization_id=p_tenant AND e.user_id=v_actor AND e.id=public.current_hr_employee_id(p_tenant)
   AND e.is_active IS TRUE AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp());
 IF v_employee IS NULL THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='record' THEN
  SELECT * INTO v_note FROM public.finance_expense_reports r
  WHERE r.organization_id=p_tenant AND r.id=p_report AND r.archived_at IS NULL FOR UPDATE;
 ELSE
  SELECT * INTO v_note FROM public.finance_expense_reports r
  WHERE r.organization_id=p_tenant AND r.id=p_report AND r.archived_at IS NULL;
 END IF;
 IF NOT FOUND OR p6one_finance_expense.project_visible(p_tenant,v_note.project_id) IS NOT TRUE
  OR EXISTS(SELECT FROM public.finance_expense_items i WHERE i.report_id=p_report AND i.archived_at IS NULL
    AND (i.organization_id IS DISTINCT FROM p_tenant OR p6one_finance_expense.project_visible(p_tenant,i.project_id) IS NOT TRUE))
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_owner FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.id=v_note.employee_id AND e.is_active;
 IF NOT FOUND OR v_owner.user_id IS NULL THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;

 v_cash:=p6one_finance_expense.workflow_treasury_allowed(p_tenant,v_employee,v_actor,
   v_owner.id,v_owner.user_id,v_owner.manager_employee_id,v_note.manager_approved_by);
 IF (p_action='record' AND v_cash IS NOT TRUE)
   OR (p_action='get' AND v_cash IS NOT TRUE AND v_actor<>v_owner.user_id
      AND p6one_finance_expense.workflow_finance_allowed(p_tenant,v_employee,v_actor,v_owner.id,v_owner.user_id,
        v_owner.manager_employee_id,v_note.manager_approved_by) IS NOT TRUE)
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_DENIED' USING ERRCODE='42501'; END IF;

 -- Lock and reuse the audited Finance decision, including the manager/finance identities and approved amount.
 SELECT a.id INTO v_finance_audit FROM p6one_finance_expense.workflow_receipts r
 JOIN public.canonical_audit_events a ON a.id=r.audit_id AND a.organization_id=r.organization_id
   AND a.target_id=r.report_id AND a.actor_user_id=r.actor_user_id
 JOIN public.hr_employees f ON f.organization_id=a.organization_id AND f.id=v_note.finance_approved_by
   AND f.user_id=a.actor_user_id
 WHERE r.organization_id=p_tenant AND r.report_id=p_report AND r.payload->>'action'='finance_approve'
   AND r.receipt->>'status'='finance_approved' AND a.action_key='finance.expense.finance_approve'
   AND a.target_type='finance_expense_report' AND a.result='success'
   AND a.metadata->>'actorEmployeeId'=v_note.finance_approved_by::text
   AND (a.metadata->>'amount')::numeric=v_note.total_amount
 ORDER BY a.id DESC LIMIT 1;

 IF p_action='get' THEN
  SELECT audit_id INTO v_record_audit FROM p6one_finance_expense.workflow_receipts
   WHERE organization_id=p_tenant AND report_id=p_report AND payload->>'action'='record_reimbursement'
   ORDER BY audit_id DESC LIMIT 1;
  RETURN jsonb_build_object('organizationId',p_tenant,'reportId',p_report,'status',v_note.status,'revision',v_note.updated_at,
    'amount',v_note.reimbursable_amount,'currency','EUR','paidOn',v_note.paid_at::date,
    'auditId',v_record_audit::text,
    'canRecord',coalesce(v_cash AND v_note.status='finance_approved' AND v_note.paid_at IS NULL
      AND v_finance_audit IS NOT NULL AND v_note.reimbursable_amount>0
      AND p6one_finance_expense.workflow_finance_proof(p_tenant,p_report),false));
 END IF;

 SELECT * INTO v_receipt FROM p6one_finance_expense.workflow_receipts
 WHERE organization_id=p_tenant AND report_id=p_report AND command_id=p_command;
 IF FOUND THEN
  IF v_receipt.actor_user_id IS DISTINCT FROM v_actor OR v_receipt.payload->>'action' IS DISTINCT FROM 'record_reimbursement'
    OR v_receipt.payload->>'bankReference' IS DISTINCT FROM v_reference
    OR (v_receipt.payload->>'revision')::timestamptz IS DISTINCT FROM p_revision
  THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_CONFLICT' USING ERRCODE='PT409'; END IF;
  RETURN v_receipt.receipt;
 END IF;
 IF v_note.status<>'finance_approved' OR v_note.paid_at IS NOT NULL OR v_note.updated_at IS DISTINCT FROM p_revision
  OR v_note.finance_approved_at IS NULL OR v_note.finance_approved_by IS NULL OR v_finance_audit IS NULL
  OR NOT (v_note.reimbursable_amount>0 AND v_note.reimbursable_amount<=v_note.total_amount)
  OR p6one_finance_expense.workflow_finance_proof(p_tenant,p_report) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_CONFLICT' USING ERRCODE='PT409'; END IF;

 BEGIN
  SELECT v.id AS version_id,d.id AS document_id,o.id AS object_id,o.updated_at AS object_updated_at,
   v.metadata->'expenseReimbursement' AS facts,a.id AS audit_id
  INTO STRICT v_candidate
  FROM public.platform_document_catalog d JOIN public.document_versions v
   ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
  JOIN storage.objects o ON o.bucket_id='p6one-demo360-private'
   AND o.name=p6one_demo_ged.managed_version_path(p_tenant,d.id,v.id)
  JOIN storage.buckets b ON b.id=o.bucket_id AND b.public IS FALSE
  JOIN public.canonical_audit_events a ON a.organization_id=p_tenant AND a.target_id=p_report
   AND a.action_key='finance.expense.reimbursement.evidence.approve' AND a.target_type='finance_expense_report'
   AND a.result='success' AND a.metadata->>'versionId'=v.id::text AND a.metadata->>'objectId'=o.id::text
   AND (a.metadata->>'uploadedAt')::timestamptz=o.updated_at
  WHERE d.organization_id=p_tenant AND d.module_key='finance' AND d.category='expense_reimbursement_statement'
   AND d.phase='expenses' AND d.status='approved' AND d.archived_at IS NULL AND d.source_reference=v_reference
   AND v.status='ACTIVE' AND v.classification='internal'
   AND v.metadata#>>'{expenseReimbursement,reportId}'=p_report::text
   AND v.metadata#>>'{expenseReimbursement,employeeId}'=v_note.employee_id::text
   AND v.metadata#>>'{expenseReimbursement,direction}'='out'
   AND v.metadata#>>'{expenseReimbursement,currency}'='EUR'
   AND v.metadata#>'{expenseReimbursement,amount}'=to_jsonb(v_note.reimbursable_amount)
   AND v.metadata#>>'{expenseReimbursement,financeAuditId}'=v_finance_audit::text
   AND o.owner_id IS NOT NULL AND a.actor_user_id::text<>o.owner_id AND a.actor_user_id<>v_owner.user_id
   AND o.metadata->>'mimetype'='application/pdf'
   AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::integer BETWEEN 1 AND 10485760 ELSE false END
   AND p6one_demo_ged.object_allowed(o.name,false) IS TRUE
   AND p6one_demo_ged.managed_version_veto(p_tenant,v.id,v_actor) IS FALSE
   FOR SHARE OF d,v,o;
 EXCEPTION WHEN no_data_found OR too_many_rows THEN
  RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_EVIDENCE_UNCONFIRMED' USING ERRCODE='42501';
 END;
 v_proof_audit:=v_candidate.audit_id;
 IF coalesce(v_candidate.facts->>'bookedOn','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
  RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_EVIDENCE_UNCONFIRMED' USING ERRCODE='42501';
 END IF;
 v_recorded_on:=(v_candidate.facts->>'bookedOn')::date;
 IF v_recorded_on<v_note.finance_approved_at::date OR v_recorded_on>CURRENT_DATE THEN
  RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_EVIDENCE_UNCONFIRMED' USING ERRCODE='42501';
 END IF;

 UPDATE public.finance_expense_reports SET status='paid',paid_at=v_recorded_on::timestamptz,
   reimbursement_reference=v_reference,updated_at=clock_timestamp()
 WHERE id=p_report AND organization_id=p_tenant RETURNING * INTO STRICT v_note;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,p_tenant,'finance.expense.record_reimbursement','finance_expense_report',p_report,'success',
  jsonb_build_object('commandId',p_command,'financeAuditId',v_finance_audit::text,'evidenceAuditId',v_proof_audit::text,
   'evidenceVersionId',v_candidate.version_id,'objectId',v_candidate.object_id,
   'paidOn',v_recorded_on,'amount',v_note.reimbursable_amount,'currency','EUR','revision',v_note.updated_at))
 RETURNING id INTO v_record_audit;
 v_result:=jsonb_build_object('organizationId',p_tenant,'reportId',p_report,'status',v_note.status,'revision',v_note.updated_at,
   'amount',v_note.reimbursable_amount,'currency','EUR','paidOn',v_recorded_on,'auditId',v_record_audit::text,'canRecord',false);
 INSERT INTO p6one_finance_expense.workflow_receipts(organization_id,report_id,command_id,actor_user_id,audit_id,payload,receipt)
 VALUES(p_tenant,p_report,p_command,v_actor,v_record_audit,jsonb_build_object('action','record_reimbursement','bankReference',v_reference,
   'evidenceVersionId',v_candidate.version_id,'revision',p_revision),v_result);
 RETURN v_result;
EXCEPTION WHEN unique_violation THEN
 RAISE EXCEPTION 'FINANCE_REIMBURSEMENT_CONFLICT' USING ERRCODE='PT409';
END
$reimbursement$;
REVOKE ALL ON FUNCTION public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz) TO authenticated;
COMMIT;
