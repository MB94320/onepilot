BEGIN;
DO $typed$
DECLARE
 v_core text:=pg_get_functiondef('p6one_finance_period.bank_evidence_core(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean,uuid)'::regprocedure);
 v_rows text:=pg_get_functiondef('public.p6one_finance_bank_evidence_row(uuid,uuid,boolean)'::regprocedure);
 v_storage text:=pg_get_functiondef('p6one_finance_period.bank_evidence_storage(uuid,uuid,uuid,text,boolean)'::regprocedure);
 v_pair text[];
BEGIN
 IF to_regprocedure('p6one_finance_period.bank_evidence_expense_target(uuid,uuid)') IS NULL
  OR to_regprocedure('public.p6one_finance_expense_reimbursement(uuid,uuid,text,text,uuid,timestamptz)') IS NULL
  OR md5(v_core)<>'2ce14a65da85fcf2cd3076c3ea838fee'
  OR md5(v_rows)<>'78fc9dec66cee256334dcc56722d8797'
  OR md5(v_storage)<>'f08e5b8194b3aea91c55569bc445b541'
 THEN RAISE EXCEPTION 'BANK_REIMBURSEMENT_DEPENDENCIES'; END IF;
 FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
  ARRAY[$CB0$p6one_finance_period.bank_evidence_core($CB0$,$CA0$p6one_finance_period.bank_evidence_typed($CA0$],
  ARRAY[$CB1$p_invoice uuid DEFAULT NULL::uuid)$CB1$,$CA1$p_invoice uuid DEFAULT NULL::uuid, p_report uuid DEFAULT NULL::uuid)$CA1$],
  ARRAY[$CB2$ v_target uuid:=coalesce(p_invoice,p_period);$CB2$,$CA2$ v_expense jsonb;
 v_claim text:=CASE WHEN p_report IS NULL THEN 'bankReceipt' ELSE 'expenseReimbursement' END;
 v_category text:=CASE WHEN p_report IS NULL THEN 'bank_statement' ELSE 'expense_reimbursement_statement' END;
 v_phase text:=CASE WHEN p_report IS NULL THEN 'collections' ELSE 'expenses' END;
 v_event text:=CASE WHEN p_report IS NULL THEN 'finance.collection.evidence.' ELSE 'finance.expense.reimbursement.evidence.' END;
 v_target uuid:=coalesce(p_report,p_invoice,p_period);$CA2$],
  ARRAY[$CB3$v_target_type text:=CASE WHEN p_invoice IS NULL THEN 'project_financial_period' ELSE 'billing_invoice' END;$CB3$,$CA3$v_target_type text:=CASE WHEN p_report IS NOT NULL THEN 'finance_expense_report'
   WHEN p_invoice IS NOT NULL THEN 'billing_invoice' ELSE 'project_financial_period' END;$CA3$],
  ARRAY[$CB4$ IF p_tenant IS NULL OR (CASE WHEN p_invoice IS NULL THEN$CB4$,$CA4$ IF p_tenant IS NULL OR (CASE WHEN p_report IS NOT NULL THEN
   p_project IS NOT NULL OR p_period IS NOT NULL OR p_invoice IS NOT NULL
  WHEN p_invoice IS NULL THEN$CA4$],
  ARRAY[$CB5$  IF p_invoice IS NULL THEN
   PERFORM$CB5$,$CA5$  IF p_report IS NULL AND p_invoice IS NULL THEN
   PERFORM$CA5$],
  ARRAY[$CB6$  END IF;
 END IF;
 IF p_invoice IS NULL THEN
  SELECT f.* INTO v_period$CB6$,$CA6$  ELSIF p_report IS NOT NULL THEN
   PERFORM 1 FROM public.finance_expense_reports r WHERE r.organization_id=p_tenant AND r.id=p_report
    AND r.archived_at IS NULL FOR SHARE;
  END IF;
 END IF;
 IF p_report IS NOT NULL THEN
  v_expense:=p6one_finance_period.bank_evidence_expense_target(p_tenant,p_report);
  IF v_expense IS NULL THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  v_currency:=v_expense->>'currency';
  v_invoice_reference:=v_expense->>'reportNumber';
  v_invoice_date:=(v_expense->>'earliestDate')::date;
  v_balance:=(v_expense->>'amount')::numeric;
 ELSIF p_invoice IS NULL THEN
  SELECT f.* INTO v_period$CA6$],
  ARRAY[$CB7$  IF public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE$CB7$,$CA7$  IF (CASE WHEN p_report IS NULL THEN public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS NOT TRUE
    ELSE v_expense->>'canDeposit' IS DISTINCT FROM 'true' OR p_amount IS DISTINCT FROM v_balance END)$CA7$],
  ARRAY[$CB8$  v_expected:=jsonb_build_object('invoiceReference',v_invoice_reference,
    'bookedOn',p_booked_on,'amount',p_amount,'currency',v_currency)
   || CASE WHEN p_invoice IS NULL THEN jsonb_build_object('projectId',p_project,'periodId',p_period)
     ELSE jsonb_build_object('invoiceId',p_invoice) END;$CB8$,$CA8$  v_expected:=jsonb_build_object('bookedOn',p_booked_on,'amount',p_amount,'currency',v_currency)
   || CASE WHEN p_report IS NOT NULL THEN jsonb_build_object('reportId',p_report,'employeeId',v_expense->'employeeId',
        'direction','out','financeAuditId',v_expense->'financeAuditId')
     WHEN p_invoice IS NULL THEN jsonb_build_object('invoiceReference',v_invoice_reference,'projectId',p_project,'periodId',p_period)
     ELSE jsonb_build_object('invoiceReference',v_invoice_reference,'invoiceId',p_invoice) END;
  IF EXISTS(SELECT FROM public.platform_document_catalog d WHERE d.organization_id=p_tenant AND d.module_key='finance'
    AND d.category IN ('bank_statement','expense_reimbursement_statement') AND d.category<>v_category
    AND d.source_reference=v_reference AND d.archived_at IS NULL)
  THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_CONFLICT' USING ERRCODE='PT409'; END IF;$CA8$],
  ARRAY[$CB9$d.category='bank_statement' AND d.module_key='finance'$CB9$,$CA9$d.category=v_category AND d.module_key='finance'$CA9$],
  ARRAY[$CB10$  IF v_version.metadata#>>'{bankReceipt,periodId}' IS DISTINCT FROM p_period::text
   OR v_version.metadata#>>'{bankReceipt,projectId}' IS DISTINCT FROM p_project::text
   OR v_version.metadata#>>'{bankReceipt,invoiceId}' IS DISTINCT FROM p_invoice::text$CB10$,$CA10$  IF (CASE WHEN p_report IS NOT NULL THEN v_version.metadata#>>'{expenseReimbursement,reportId}' IS DISTINCT FROM p_report::text
    OR v_version.metadata#>'{expenseReimbursement,employeeId}' IS DISTINCT FROM v_expense->'employeeId'
   ELSE v_version.metadata#>>'{bankReceipt,periodId}' IS DISTINCT FROM p_period::text
    OR v_version.metadata#>>'{bankReceipt,projectId}' IS DISTINCT FROM p_project::text
    OR v_version.metadata#>>'{bankReceipt,invoiceId}' IS DISTINCT FROM p_invoice::text END)$CA10$],
  ARRAY[$CB11$OR v_version.metadata->'bankReceipt' IS DISTINCT FROM v_expected$CB11$,$CA11$OR v_version.metadata->v_claim IS DISTINCT FROM v_expected$CA11$],
  ARRAY[$CB12$   CASE WHEN p_synthetic THEN 'Recette synthétique — attestation bancaire' ELSE 'Attestation bancaire' END,
   'finance','collections','bank_statement','PDF','1','draft',v_reference);$CB12$,$CA12$   CASE WHEN p_report IS NOT NULL THEN
       CASE WHEN p_synthetic THEN 'Recette synthétique — preuve de remboursement' ELSE 'Attestation de remboursement' END
     WHEN p_synthetic THEN 'Recette synthétique — attestation bancaire' ELSE 'Attestation bancaire' END,
   'finance',v_phase,v_category,'PDF','1','draft',v_reference);$CA12$],
  ARRAY[$CB13$   'bankReceipt',v_expected,'bankEvidence',v_request)$CB13$,$CA13$   v_claim,v_expected,'bankEvidence',v_request)$CA13$],
  ARRAY[$CB14$VALUES(v_actor,p_tenant,'finance.collection.evidence.reserve',v_target_type,v_target,'success',$CB14$,$CA14$VALUES(v_actor,p_tenant,v_event||'reserve',v_target_type,v_target,'success',$CA14$],
  ARRAY[$CB15$ v_review:=p6one_finance_period.bank_evidence_can_review(p_tenant,v_author) IS TRUE
   AND$CB15$,$CA15$ v_review:=(CASE WHEN p_report IS NULL THEN p6one_finance_period.bank_evidence_can_review(p_tenant,v_author) IS TRUE
      ELSE v_actor IS DISTINCT FROM v_author AND v_expense->>'canReview'='true' END)
   AND$CA15$],
  ARRAY[$CB16$    OR v_version.metadata#>>'{bankReceipt,invoiceReference}' IS DISTINCT FROM v_invoice_reference
    OR v_version.metadata#>>'{bankReceipt,currency}' IS DISTINCT FROM v_currency
    OR v_invoice_date IS NULL OR (v_version.metadata#>>'{bankReceipt,bookedOn}')::date<v_invoice_date$CB16$,$CA16$    OR (CASE WHEN p_report IS NOT NULL THEN
        v_version.metadata#>'{expenseReimbursement,financeAuditId}' IS DISTINCT FROM v_expense->'financeAuditId'
        OR v_version.metadata#>'{expenseReimbursement,amount}' IS DISTINCT FROM v_expense->'amount'
        OR v_version.metadata#>>'{expenseReimbursement,direction}' IS DISTINCT FROM 'out'
      ELSE v_version.metadata#>>'{bankReceipt,invoiceReference}' IS DISTINCT FROM v_invoice_reference END)
    OR v_version.metadata->v_claim->>'currency' IS DISTINCT FROM v_currency
    OR v_invoice_date IS NULL OR (v_version.metadata->v_claim->>'bookedOn')::date<v_invoice_date$CA16$],
  ARRAY[$CB17$VALUES(v_actor,p_tenant,'finance.collection.evidence.'||p_action,v_target_type,v_target,'success',$CB17$,$CA17$VALUES(v_actor,p_tenant,v_event||p_action,v_target_type,v_target,'success',$CA17$],
  ARRAY[$CB18$   || CASE WHEN p_invoice IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('invoiceId',p_invoice) END$CB18$,$CA18$   || CASE WHEN p_report IS NOT NULL THEN jsonb_build_object('reportId',p_report)
      WHEN p_invoice IS NOT NULL THEN jsonb_build_object('invoiceId',p_invoice) ELSE '{}'::jsonb END$CA18$],
  ARRAY[$CB19$'facts',v_version.metadata->'bankReceipt'$CB19$,$CA19$'facts',v_version.metadata->v_claim$CA19$],
  ARRAY[$CB20$'canUpload',v_author=v_actor AND v_version.status='PENDING'$CB20$,$CA20$'canUpload',v_author=v_actor AND (p_report IS NULL OR v_expense->>'canDeposit'='true') AND v_version.status='PENDING'$CA20$]
 ] LOOP
  IF (length(v_core)-length(replace(v_core,v_pair[1],'')))/length(v_pair[1])<>1
  THEN RAISE EXCEPTION 'BANK_REIMBURSEMENT_CORE_PREDECESSOR'; END IF;
  v_core:=replace(v_core,v_pair[1],v_pair[2]);
 END LOOP;
 FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
  ARRAY[$RB0$v_version uuid; v_status text;$RB0$,$RA0$v_version uuid; v_status text; v_category text; v_expense jsonb;$RA0$],
  ARRAY[$RB1$SELECT d.status,v.id,v.metadata->'bankReceipt',v.metadata->'bankEvidence'
 INTO v_status,v_version,v_receipt,v_pending$RB1$,$RA1$SELECT d.status,v.id,CASE WHEN d.category='bank_statement' THEN v.metadata->'bankReceipt'
    ELSE v.metadata->'expenseReimbursement' END,v.metadata->'bankEvidence',d.category
 INTO v_status,v_version,v_receipt,v_pending,v_category$RA1$],
  ARRAY[$RB2$d.category='bank_statement' AND d.module_key='finance'$RB2$,$RA2$d.category IN ('bank_statement','expense_reimbursement_statement') AND d.module_key='finance'$RA2$],
  ARRAY[$RB3$ IF p_write OR v_receipt IS NULL OR v_pending IS NULL THEN RETURN false; END IF;$RB3$,$RA3$ IF p_write OR v_receipt IS NULL OR v_pending IS NULL THEN RETURN false; END IF;
 IF v_category='expense_reimbursement_statement' THEN
   v_expense:=p6one_finance_period.bank_evidence_expense_target(p_tenant,(v_receipt->>'reportId')::uuid);
   RETURN coalesce(v_expense IS NOT NULL AND p6one_demo_ged.managed_version_veto(p_tenant,v_version,auth.uid()) IS FALSE
    AND (v_status='approved' OR auth.uid()=(v_pending->>'author')::uuid OR v_expense->>'canReview'='true'),false);
 END IF;$RA3$]
 ] LOOP
  IF (length(v_rows)-length(replace(v_rows,v_pair[1],'')))/length(v_pair[1])<>1
  THEN RAISE EXCEPTION 'BANK_REIMBURSEMENT_ROW_PREDECESSOR'; END IF;
  v_rows:=replace(v_rows,v_pair[1],v_pair[2]);
 END LOOP;
 FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
  ARRAY[$SB0$v_author uuid; v_actor uuid:=auth.uid();$SB0$,$SA0$v_author uuid; v_actor uuid:=auth.uid(); v_expense jsonb;$SA0$],
  ARRAY[$SB1$category='bank_statement' AND module_key='finance'$SB1$,$SA1$category IN ('bank_statement','expense_reimbursement_statement') AND module_key='finance'$SA1$],
  ARRAY[$SB2$d.category='bank_statement' AND d.module_key='finance'$SB2$,$SA2$d.category IN ('bank_statement','expense_reimbursement_statement') AND d.module_key='finance'$SA2$],
  ARRAY[$SB3$ IF v_version.status<>'PENDING' OR v_status<>'draft' THEN RETURN false; END IF;
 IF p_write THEN$SB3$,$SA3$ IF v_version.status<>'PENDING' OR v_status<>'draft' THEN RETURN false; END IF;
 IF v_version.metadata ? 'expenseReimbursement' THEN
  v_expense:=p6one_finance_period.bank_evidence_expense_target(p_tenant,(v_version.metadata#>>'{expenseReimbursement,reportId}')::uuid);
  IF v_expense IS NULL THEN RETURN false; END IF;
  IF p_write THEN
    RETURN to_regprocedure('public.p6one_finance_expense_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)') IS NOT NULL
      AND v_actor=v_author AND (v_version.metadata#>>'{bankEvidence,expiresAt}')::timestamptz>statement_timestamp()
      AND v_expense->>'canDeposit'='true';
  END IF;
  RETURN v_actor=v_author OR v_expense->>'canReview'='true';
 END IF;
 IF p_write THEN$SA3$]
 ] LOOP
  IF (length(v_storage)-length(replace(v_storage,v_pair[1],'')))/length(v_pair[1])<>1
  THEN RAISE EXCEPTION 'BANK_REIMBURSEMENT_STORAGE_PREDECESSOR'; END IF;
  v_storage:=replace(v_storage,v_pair[1],v_pair[2]);
 END LOOP;
 EXECUTE v_core;
 EXECUTE v_rows;
 EXECUTE v_storage;
END
$typed$;
REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_typed(
 uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- The two existing incoming wrappers continue to call the same public signatures.
CREATE OR REPLACE FUNCTION p6one_finance_period.bank_evidence_core(
 p_tenant uuid,p_project uuid,p_period uuid,p_action text,p_reference text,p_amount numeric DEFAULT NULL,
 p_booked_on date DEFAULT NULL,p_command uuid DEFAULT NULL,p_version uuid DEFAULT NULL,p_object uuid DEFAULT NULL,
 p_uploaded_at timestamptz DEFAULT NULL,p_synthetic boolean DEFAULT false,p_invoice uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $incoming$
 SELECT p6one_finance_period.bank_evidence_typed(p_tenant,p_project,p_period,p_action,p_reference,p_amount,
   p_booked_on,p_command,p_version,p_object,p_uploaded_at,p_synthetic,p_invoice,NULL)
$incoming$;
CREATE FUNCTION public.p6one_finance_expense_bank_evidence(
 p_tenant uuid,p_report uuid,p_action text,p_reference text,p_amount numeric DEFAULT NULL,
 p_booked_on date DEFAULT NULL,p_command uuid DEFAULT NULL,p_version uuid DEFAULT NULL,p_object uuid DEFAULT NULL,
 p_uploaded_at timestamptz DEFAULT NULL,p_synthetic boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $outgoing$
DECLARE v_scope jsonb;
BEGIN
 IF p_report IS NULL THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='scope' THEN
  IF num_nonnulls(p_reference,p_amount,p_booked_on,p_command,p_version,p_object,p_uploaded_at)<>0
  THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_INVALID' USING ERRCODE='22023'; END IF;
  v_scope:=p6one_finance_period.bank_evidence_expense_target(p_tenant,p_report);
  IF v_scope IS NULL THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('organizationId',p_tenant,'reportId',p_report,
   'canDeposit',v_scope->'canDeposit','canReview',v_scope->'canReview');
 END IF;
 RETURN p6one_finance_period.bank_evidence_typed(p_tenant,NULL,NULL,p_action,p_reference,p_amount,
   p_booked_on,p_command,p_version,p_object,p_uploaded_at,p_synthetic,NULL,p_report);
END
$outgoing$;
REVOKE ALL ON FUNCTION public.p6one_finance_expense_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_expense_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 TO authenticated;

CREATE POLICY finance_reimbursement_bank_catalogue_insert ON public.platform_document_catalog AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK (category IS DISTINCT FROM 'expense_reimbursement_statement');
CREATE POLICY finance_reimbursement_bank_catalogue_update ON public.platform_document_catalog AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (category IS DISTINCT FROM 'expense_reimbursement_statement') WITH CHECK (category IS DISTINCT FROM 'expense_reimbursement_statement');
CREATE POLICY finance_reimbursement_bank_catalogue_delete ON public.platform_document_catalog AS RESTRICTIVE FOR DELETE TO authenticated
 USING (category IS DISTINCT FROM 'expense_reimbursement_statement');
CREATE INDEX finance_reimbursement_bank_reference ON public.platform_document_catalog(organization_id,source_reference)
 WHERE module_key='finance' AND category='expense_reimbursement_statement' AND archived_at IS NULL;
NOTIFY pgrst,'reload schema';
COMMIT;
