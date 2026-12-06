-- PCA derives the deferred net amount from one immutable issued invoice line.
-- This extends the canonical journal without synthetic acceptance or purchase entries.
BEGIN;

CREATE FUNCTION p6one_billing_drafts.advance_bdf_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$SELECT true$$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.advance_bdf_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.issue_advance_bdf(p_tenant uuid,p_id uuid,p_version integer,p_source jsonb,p_customer text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE
 v_existing p6one_billing_drafts.issued_references%ROWTYPE;
 v_order record;
 v_line jsonb;
 v_contract jsonb;
 v_lines jsonb:='[]';
 v_start date:=(p_source->>'periodStart')::date;
 v_end date:=(p_source->>'periodEnd')::date;
 v_snapshot jsonb;
 v_project uuid;
BEGIN
 IF p6one_billing_drafts.advance_bdf_enabled() IS NOT TRUE
  OR v_start IS NULL OR v_end IS NULL OR NOT isfinite(v_start) OR NOT isfinite(v_end)
  OR v_start<=current_date OR v_end<v_start OR p_customer IS NULL
 THEN RAISE EXCEPTION 'BILLING_ADVANCE_FUTURE_CONTRACT_REQUIRED' USING ERRCODE='22023'; END IF;
 PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant);
 IF p6one_session_read.require_active(true) IS NULL
  OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
  OR p6one_billing_drafts.billing_action_allowed(p_tenant,'issue') IS NOT TRUE
  OR p6one_billing_drafts.billing_objects_allowed(p_tenant,p_id,'APPROVE') IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_ADVANCE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_existing FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
  SELECT snapshot INTO STRICT v_snapshot FROM p6one_billing_drafts.issued_snapshots
   WHERE organization_id=p_tenant AND reference=v_existing.reference;
  IF v_snapshot->>'billingPurpose' IS DISTINCT FROM 'contractual_advance' THEN
   RAISE EXCEPTION 'BILLING_ADVANCE_ALREADY_ISSUED' USING ERRCODE='PT409';
  END IF;
  RETURN jsonb_build_object('id',p_id,'version',v_existing.draft_version,'reference',v_existing.reference,'issuedAt',v_existing.issued_at);
 END IF;
 IF jsonb_typeof(p_source->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(p_source->'lines') NOT BETWEEN 1 AND 200
 THEN RAISE EXCEPTION 'BILLING_ADVANCE_CONTRACT_LINE_REQUIRED' USING ERRCODE='22023'; END IF;
 FOR v_line IN SELECT value FROM jsonb_array_elements(p_source->'lines') LOOP
  v_project:=coalesce(v_line->>'projectId',CASE WHEN p_source->>'lineProjectsStored' IS DISTINCT FROM 'true'
   THEN p_source->>'projectId' END)::uuid;
  SELECT o.id,o.reference,project.code,version.id AS version_id,version.lines
  INTO v_order
  FROM public.commercial_documents o
  JOIN LATERAL (SELECT current_version.id,current_version.lines,current_version.costing_version_id,
    current_version.published_at FROM p6one_delivery.order_versions current_version
    WHERE current_version.organization_id=o.organization_id AND current_version.order_id=o.id
      AND current_version.status='PUBLISHED' ORDER BY current_version.version DESC LIMIT 1) version ON true
  JOIN p6one_delivery.costing_versions costing ON costing.organization_id=o.organization_id AND costing.id=version.costing_version_id
  JOIN public.project_projects project ON project.organization_id=o.organization_id AND project.id=v_project
  WHERE o.organization_id=p_tenant AND o.id=(v_line->>'orderId')::uuid AND o.document_type='order'
   AND o.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED','CANCELLED')
   AND o.third_party_id=(p_source->>'clientId')::uuid AND costing.currency=p_source->>'currency'
   AND version.published_at IS NOT NULL AND project.archived_at IS NULL
   AND project.source_snapshot->>'order_version_id'=version.id::text
   AND public.p6one_authorize(p_tenant,'projects','READ','project',project.id) IS TRUE
   AND public.p6one_authorize(p_tenant,'commerce','READ','contract',o.id) IS TRUE
  FOR SHARE OF o,project;
  IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ADVANCE_DENIED' USING ERRCODE='42501'; END IF;
  SELECT value INTO v_contract FROM jsonb_array_elements(v_order.lines)
   WHERE value->>'id'=v_line->>'orderLineId' AND coalesce(value->>'status','PENDING')<>'CANCELLED';
  IF NOT FOUND OR v_contract->>'dueDate' IS DISTINCT FROM v_end::text
   OR (v_contract->>'quantity')::numeric IS DISTINCT FROM (v_line->>'quantity')::numeric
   OR (v_contract->>'unitPrice')::numeric IS DISTINCT FROM (v_line->>'unitPriceExcludingTax')::numeric
   OR v_contract->>'lot' IS DISTINCT FROM coalesce(v_line->>'lotLabel','')
   OR coalesce(v_line->>'totalCents','') !~ '^[1-9][0-9]{0,12}$'
  THEN RAISE EXCEPTION 'BILLING_ADVANCE_CONTRACT_LINE_MISMATCH' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT FROM jsonb_array_elements(v_lines) seen WHERE seen->>'orderId'=v_order.id::text
   AND seen->>'orderLineId'=v_line->>'orderLineId')
   OR EXISTS(SELECT FROM p6one_billing_drafts.issued_snapshots issued
    CROSS JOIN LATERAL jsonb_array_elements(issued.snapshot->'lines') prior
    WHERE issued.organization_id=p_tenant AND issued.snapshot->>'billingPurpose'='contractual_advance'
     AND prior->>'orderId'=v_order.id::text AND prior->>'orderLineId'=v_line->>'orderLineId'
     AND NOT p6one_billing_drafts.billing_lifecycle_cancelled(p_tenant,issued.reference))
  THEN RAISE EXCEPTION 'BILLING_ADVANCE_DUPLICATE_CONTRACT_LINE' USING ERRCODE='PT409'; END IF;
  v_lines:=v_lines||jsonb_build_array(v_line||jsonb_build_object('orderVersionId',v_order.version_id,
   'projectId',v_project,'projectCode',v_order.code,'orderReference',v_order.reference));
 END LOOP;
 INSERT INTO p6one_billing_drafts.issued_references(organization_id,draft_id,draft_version,document_type,reference)
 VALUES(p_tenant,p_id,p_version,'bdf',p6one_delivery.next_number(p_tenant,'bdf')) RETURNING * INTO v_existing;
 INSERT INTO p6one_billing_drafts.issued_snapshots(organization_id,reference,snapshot)
 VALUES(p_tenant,v_existing.reference,p_source||jsonb_build_object('billingPurpose','contractual_advance',
  'customerName',p_customer,'blAllocations','[]'::jsonb,'lines',v_lines));
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'billing_draft.issue','finance_billing_document_draft',p_id,'success',
  jsonb_build_object('reference',v_existing.reference,'version',v_existing.draft_version,'kind','bdf','purpose','contractual_advance'));
 RETURN jsonb_build_object('id',p_id,'version',v_existing.draft_version,'reference',v_existing.reference,'issuedAt',v_existing.issued_at);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.issue_advance_bdf(uuid,uuid,integer,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.invoice_contract_matches(p_left jsonb,p_right jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $body$
 SELECT p_left->>'orderId' IS NOT NULL AND p_left->>'orderLineId' IS NOT NULL
  AND (p_left->>'orderId',p_left->>'orderLineId')=(p_right->>'orderId',p_right->>'orderLineId');
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.invoice_contract_matches(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.invoice_advance_to_settle(p_tenant uuid,p_source jsonb,p_kind text)
RETURNS p6one_billing_drafts.issued_invoices
LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE v_advance p6one_billing_drafts.issued_invoices%ROWTYPE; v_candidate p6one_billing_drafts.issued_invoices%ROWTYPE; v_matches jsonb;
BEGIN
 FOR v_candidate IN SELECT prior.* FROM p6one_billing_drafts.issued_invoices prior
  JOIN p6one_billing_drafts.issued_snapshots frozen ON (frozen.organization_id,frozen.reference)=(prior.organization_id,prior.bdf_reference)
  WHERE prior.organization_id=p_tenant AND prior.kind='deposit'
   AND frozen.snapshot->>'billingPurpose'='contractual_advance'
   AND NOT EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices credit
    WHERE credit.organization_id=p_tenant AND credit.corrects_id=prior.id)
   AND EXISTS(SELECT FROM jsonb_array_elements(prior.snapshot->'lines') b
    CROSS JOIN LATERAL jsonb_array_elements(p_source->'lines') a
    WHERE p6one_billing_drafts.invoice_contract_matches(a,b))
 LOOP
  IF p_kind<>'invoice' OR v_advance.id IS NOT NULL OR v_candidate.snapshot->>'currency' IS DISTINCT FROM p_source->>'currency'
   OR v_candidate.snapshot->>'clientId' IS DISTINCT FROM p_source->>'clientId'
   OR EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices settled
    WHERE settled.organization_id=p_tenant AND settled.kind='invoice' AND settled.snapshot->>'depositReference'=v_candidate.reference
      AND NOT EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices credit
        WHERE credit.organization_id=p_tenant AND credit.corrects_id=settled.id))
  THEN RAISE EXCEPTION 'BILLING_ADVANCE_SETTLEMENT_CONFLICT' USING ERRCODE='PT409'; END IF;
  SELECT jsonb_agg(b.item ORDER BY a.ord) INTO v_matches
   FROM jsonb_array_elements(p_source->'lines') WITH ORDINALITY AS a(item,ord)
   CROSS JOIN LATERAL jsonb_array_elements(v_candidate.snapshot->'lines') AS b(item)
   WHERE p6one_billing_drafts.invoice_contract_matches(a.item,b.item)
    AND (a.item->>'quantity')::numeric=(b.item->>'quantity')::numeric
    AND (a.item->>'unitPriceExcludingTax')::numeric=(b.item->>'unitPriceExcludingTax')::numeric
    AND (a.item->>'projectId',a.item->>'unit') IS NOT DISTINCT FROM (b.item->>'projectId',b.item->>'unit');
  IF v_matches IS NULL OR jsonb_array_length(v_matches)<>jsonb_array_length(p_source->'lines')
   OR jsonb_array_length(v_matches)<>jsonb_array_length(v_candidate.snapshot->'lines')
  THEN RAISE EXCEPTION 'BILLING_ADVANCE_SETTLEMENT_REQUIRES_MATCHED_LINES' USING ERRCODE='PT409'; END IF;
  v_advance:=v_candidate;
  v_advance.snapshot:=jsonb_set(v_advance.snapshot,'{lines}',v_matches);
 END LOOP;
 RETURN v_advance;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.invoice_advance_to_settle(uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;

DO $advance$
DECLARE v_before text; v_after text;
BEGIN
 v_before:=pg_get_functiondef('p6one_billing_drafts.issue_bdf(uuid,uuid,integer,jsonb)'::regprocedure);
 IF strpos(v_before,'p6one_billing_drafts.get_draft(p_tenant,p_id)')=0
   OR strpos(v_before,'p6one_billing_drafts.reserve_bdf_line')=0
 THEN RAISE EXCEPTION 'BILLING_ADVANCE_BDF_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$ IF jsonb_array_length(p_allocations)<>jsonb_array_length(v_source->'lines')$old$,
 $new$ IF p_allocations='[]'::jsonb THEN
  RETURN p6one_billing_drafts.issue_advance_bdf(p_tenant,p_id,p_expected_version,v_source,v_client);
 END IF;
 IF jsonb_array_length(p_allocations)<>jsonb_array_length(v_source->'lines')$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_ADVANCE_BDF_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.bdf_issue_state(uuid,uuid)'::regprocedure);
 v_after:=replace(v_before,$old$ RETURN jsonb_build_object('canIssue',$old$,
 $new$ RETURN jsonb_build_object('canIssueAdvance',p6one_billing_drafts.advance_bdf_enabled()
  AND coalesce((v_draft->>'periodStart')::date>current_date,false),'canIssue',$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_ADVANCE_STATE_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.invoice_bdf_source(uuid,text,text,text)'::regprocedure);
 v_after:=replace(v_before,$old$  OR jsonb_array_length(v_source->'blAllocations')<>jsonb_array_length(v_source->'lines')$old$,
 $new$  OR (CASE WHEN v_source->>'billingPurpose'='contractual_advance' THEN v_source->'blAllocations'<>'[]'::jsonb
    ELSE jsonb_array_length(v_source->'blAllocations')<>jsonb_array_length(v_source->'lines') END)$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_ADVANCE_INVOICE_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.invoice_command(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb)'::regprocedure);
 v_after:=replace(v_before,$old$ v_deposit p6one_billing_drafts.issued_invoices%ROWTYPE;$old$,
 $new$ v_deposit p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_external_advance p6one_billing_drafts.issued_invoices%ROWTYPE;$new$);
 v_after:=replace(v_after,$old$ IF p_kind='credit' THEN
  SELECT * INTO v_original$old$,$new$ IF v_source->>'billingPurpose'='contractual_advance' AND p_kind<>'credit' THEN
  IF p_kind<>'deposit' OR p6one_billing_drafts.advance_bdf_enabled() IS NOT TRUE
   OR (v_source->>'periodStart')::date<=current_date OR EXISTS (
    SELECT FROM p6one_billing_drafts.issued_invoices final
    CROSS JOIN LATERAL jsonb_array_elements(final.snapshot->'lines') a
    CROSS JOIN LATERAL jsonb_array_elements(v_source->'lines') b
    WHERE final.organization_id=p_tenant AND final.kind='invoice' AND p6one_billing_drafts.invoice_contract_matches(a,b)
      AND NOT EXISTS(SELECT FROM p6one_billing_drafts.issued_invoices credit
       WHERE credit.organization_id=p_tenant AND credit.corrects_id=final.id))
  THEN RAISE EXCEPTION 'BILLING_ADVANCE_ISSUE_CONFLICT' USING ERRCODE='PT409'; END IF;
 END IF;
 IF p_kind='credit' THEN
  SELECT * INTO v_original$new$);
 v_after:=replace(v_after,$old$WHERE organization_id=p_tenant AND bdf_reference=p_bdf AND kind='invoice'))$old$,
 $new$WHERE organization_id=p_tenant AND kind='invoice' AND
      (bdf_reference=p_bdf OR snapshot->>'depositReference'=v_original.reference)))$new$);
 v_after:=replace(v_after,$old$  IF jsonb_array_length(p_tax)<>jsonb_array_length(v_source->'lines')$old$,
 $new$  IF v_source->>'billingPurpose' IS DISTINCT FROM 'contractual_advance' THEN
   v_external_advance:=p6one_billing_drafts.invoice_advance_to_settle(p_tenant,v_source,p_kind);
   IF v_external_advance.id IS NOT NULL AND v_deposit.id IS NOT NULL THEN
    RAISE EXCEPTION 'BILLING_ADVANCE_SETTLEMENT_CONFLICT' USING ERRCODE='PT409';
   END IF;
   IF v_external_advance.id IS NOT NULL THEN v_deposit:=v_external_advance; END IF;
  END IF;
  IF jsonb_array_length(p_tax)<>jsonb_array_length(v_source->'lines')$new$);
 IF v_after=v_before OR strpos(v_after,'BILLING_ADVANCE_ISSUE_CONFLICT')=0
  OR strpos(v_after,'invoice_advance_to_settle')=0 THEN RAISE EXCEPTION 'BILLING_ADVANCE_SETTLEMENT_PRECONDITION'; END IF;
 EXECUTE v_after;
END
$advance$;


CREATE FUNCTION p6one_finance_closure.pca_source_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$SELECT true$$;
REVOKE ALL ON FUNCTION p6one_finance_closure.pca_source_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.validate_pca_evidence(
 p_tenant uuid,p_month date,p_reference text,p_line integer,p_issued_id uuid,
 p_currency text,p_amount bigint,p_justification text
) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
DECLARE
 v_invoice p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_source jsonb;
 v_line jsonb;
 v_project uuid;
 v_order uuid;
 v_order_line uuid;
 v_order_version uuid;
 v_issued date;
 v_start date;
 v_end date;
 v_close date:=(p_month+interval '1 month')::date-1;
 v_net bigint;
BEGIN
 IF p6one_finance_closure.pca_source_enabled() IS NOT TRUE THEN
  RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_UNAVAILABLE' USING ERRCODE='42501';
 END IF;
 IF p_reference IS NULL OR p_reference !~ '^FAC-[1-9][0-9]{3}-[0-9]{3,10}$' OR p_line IS NULL OR p_line NOT BETWEEN 1 AND 200
 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_INVALID' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_invoice FROM p6one_billing_drafts.issued_invoices
 WHERE organization_id=p_tenant AND reference=p_reference AND kind IN ('invoice','deposit') AND (p_issued_id IS NULL OR id=p_issued_id);
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_DENIED' USING ERRCODE='42501'; END IF;
 v_source:=p6one_billing_drafts.invoice_bdf_source(p_tenant,v_invoice.bdf_reference,'READ','view');
 v_issued:=(v_invoice.issued_at AT TIME ZONE 'UTC')::date;
 v_start:=(v_source->>'periodStart')::date;
 v_end:=(v_source->>'periodEnd')::date;
 v_line:=v_invoice.snapshot->'lines'->(p_line-1);
 IF v_line IS NULL OR (v_line->>'lineNumber')::integer IS DISTINCT FROM p_line
  OR v_start IS NULL OR v_end IS NULL OR NOT isfinite(v_start) OR NOT isfinite(v_end)
  OR v_start<=v_close OR v_end<v_start OR v_issued<p_month OR v_issued>v_close
  OR COALESCE(v_line->>'netCents','') !~ '^[1-9][0-9]{0,15}$'
  OR coalesce(v_invoice.snapshot->>'currency','') !~ '^[A-Z]{3}$'
  OR v_invoice.snapshot->>'currency' IS DISTINCT FROM v_source->>'currency'
  OR (p_currency IS NOT NULL AND p_currency IS DISTINCT FROM v_invoice.snapshot->>'currency')
  OR EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices credit
    WHERE credit.organization_id=p_tenant AND credit.corrects_id=v_invoice.id
      AND (credit.issued_at AT TIME ZONE 'UTC')::date<=v_close)
 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_INVALID' USING ERRCODE='22023'; END IF;
 v_net:=(v_line->>'netCents')::bigint;
 IF v_net>9007199254740991 OR (p_amount IS NOT NULL AND p_amount<>-v_net)
 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_AMOUNT' USING ERRCODE='22023'; END IF;
 v_project:=coalesce(v_line->>'projectId',CASE WHEN v_source->>'lineProjectsStored' IS DISTINCT FROM 'true' THEN v_source->>'projectId' END)::uuid;
 v_order:=(v_line->>'orderId')::uuid;
 v_order_line:=(v_line->>'orderLineId')::uuid;
 IF v_project IS NULL OR v_order IS NULL OR v_order_line IS NULL
  OR public.p6one_authorize(p_tenant,'finance','VALIDATE','project',v_project) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'projects','READ','project',v_project) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'commerce','READ','contract',v_order) IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_DENIED' USING ERRCODE='42501'; END IF;
 SELECT published.id INTO v_order_version
 FROM public.project_projects project
 JOIN p6one_delivery.order_versions published ON published.organization_id=project.organization_id
   AND published.id::text=coalesce(v_line->>'orderVersionId',project.source_snapshot->>'order_version_id')
 JOIN public.commercial_documents order_doc ON order_doc.organization_id=published.organization_id AND order_doc.id=published.order_id
 WHERE project.organization_id=p_tenant AND project.id=v_project AND project.archived_at IS NULL
   AND project.currency=v_invoice.snapshot->>'currency'
   AND order_doc.id=v_order AND order_doc.document_type='order' AND order_doc.third_party_id::text=v_source->>'clientId'
   AND published.status='PUBLISHED' AND published.published_at IS NOT NULL
   AND EXISTS(SELECT FROM jsonb_array_elements(published.lines) line WHERE line->>'id'=v_order_line::text
    AND coalesce(line->>'status','PENDING')<>'CANCELLED');
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_SOURCE_UNVERIFIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('type','issuedInvoice','invoiceId',v_invoice.id,'invoiceReference',v_invoice.reference,
  'documentVersionId',v_invoice.id,'bdfReference',v_invoice.bdf_reference,'lineNumber',p_line,
  'orderId',v_order,'orderLineId',v_order_line,'orderVersionId',v_order_version,'projectId',v_project,
  'issuedOn',v_issued,'periodStart',v_start,'periodEnd',v_end,'ageDays',v_close-v_issued,
  'daysUntilService',v_start-v_close,'currency',v_invoice.snapshot->'currency',
  'maximumMinorUnits',v_net,'justification',btrim(p_justification));
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.validate_pca_evidence(uuid,date,text,integer,uuid,text,bigint,text)
 FROM PUBLIC,anon,authenticated,service_role;

DO $journal$
DECLARE v_before text; v_after text; v_expected integer:=0; v_signature regprocedure;
BEGIN
 v_signature:='public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)'::regprocedure;
 v_before:=pg_get_functiondef(v_signature);
 v_after:=replace(v_before,$old$    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      NULL,NULL,NULL,NULL);$old$,$new$    IF p_kind='PCA' THEN
      v_evidence := p6one_finance_closure.validate_pca_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
        NULL,NULL,NULL,NULL);
      RETURN jsonb_build_object('organizationId',p_tenant,'month',p_month,'reference',p_source_key,
        'lineNumber',p_source_line_number,'kind','PCA','issuedOn',v_evidence->'issuedOn',
        'periodStart',v_evidence->'periodStart','periodEnd',v_evidence->'periodEnd',
        'ageDays',v_evidence->'ageDays','daysUntilService',v_evidence->'daysUntilService',
        'currency',v_evidence->'currency','maximumMinorUnits',v_evidence->'maximumMinorUnits',
        'evidenceVersionId',v_evidence->'documentVersionId');
    END IF;
    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      NULL,NULL,NULL,NULL);$new$);
 v_after:=replace(v_after,$old$IF p_kind IS NOT NULL AND p_kind<>'FAE' THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE'$old$,
   $new$IF p_kind IS NOT NULL AND p_kind NOT IN ('FAE','PCA') THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE'$new$);
 IF position($pattern$IF p_kind<>'FAE' THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE'$pattern$ IN v_after)>0 THEN
  v_after:=replace(v_after,$old$    IF p_kind<>'FAE' THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE' USING ERRCODE='22023'; END IF;
    IF p_signed_minor_units<=0 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_BL_LINE_INVALID' USING ERRCODE='22023'; END IF;
    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);$old$,$new$    IF p_kind='PCA' THEN
      v_evidence := p6one_finance_closure.validate_pca_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
        p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);
    ELSIF p_kind='FAE' THEN
      IF p_signed_minor_units<=0 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_BL_LINE_INVALID' USING ERRCODE='22023'; END IF;
      v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
        p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);
    ELSE
      RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE' USING ERRCODE='22023';
    END IF;$new$);
 ELSE
  v_after:=replace(v_after,$old$    ELSIF p_kind='FAE' THEN
      IF p_signed_minor_units<=0$old$,$new$    ELSIF p_kind='PCA' THEN
      v_evidence := p6one_finance_closure.validate_pca_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
        p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);
    ELSIF p_kind='FAE' THEN
      IF p_signed_minor_units<=0$new$);
 END IF;
 v_after:=replace(v_after,$old$        AND (p_action='reverse' OR (
          public.p6one_authorize(p_tenant,'documents','READ','document',(e.source_evidence->>'documentId')::uuid) IS TRUE
          AND public.p6one_authorize(p_tenant,'documents','READ','document',p_evidence_version_id) IS TRUE
        ))$old$,$new$        AND (CASE WHEN p_action='reverse' THEN true WHEN e.kind='PCA' THEN
          p6one_finance_closure.validate_pca_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
            p_evidence_version_id,p_currency,p_signed_minor_units,p_justification)->>'type'='issuedInvoice'
          ELSE public.p6one_authorize(p_tenant,'documents','READ','document',(e.source_evidence->>'documentId')::uuid) IS TRUE
          AND public.p6one_authorize(p_tenant,'documents','READ','document',p_evidence_version_id) IS TRUE END)$new$);
 v_after:=replace(v_after,$old$e.signed_minor_units,e.source_key,e.reverses_entry_id$old$,
  $new$e.signed_minor_units,e.source_key,e.reverses_entry_id,e.source_evidence$new$);
 v_after:=replace(v_after,$old$'reconciliationKey',e.source_key,'status','posted','reversesEntryId',e.reverses_entry_id
      ) ORDER BY$old$,
  $new$'reconciliationKey',e.source_key,'status','posted','reversesEntryId',e.reverses_entry_id
      ) || CASE WHEN p_kind='PCA' AND e.kind='PCA' AND e.reverses_entry_id IS NULL THEN jsonb_build_object(
        'pcaTiming',jsonb_build_object('issuedOn',e.source_evidence->'issuedOn','serviceStart',e.source_evidence->'periodStart',
          'ageDays',e.source_evidence->'ageDays','daysUntilService',e.source_evidence->'daysUntilService'))
        ELSE '{}'::jsonb END ORDER BY$new$);
 v_after:=replace(v_after,$old$      ON p.organization_id=p_tenant AND p.month=p_month;
    RETURN v_result;$old$,$new$      ON p.organization_id=p_tenant AND p.month=p_month;
    IF p_kind='PCA' THEN
      v_result:=v_result||jsonb_build_object('pcaAvailable',p6one_finance_closure.pca_source_enabled());
    END IF;
    RETURN v_result;$new$);
 SELECT (length(v_after)-length(replace(v_after,'validate_pca_evidence','')))/length('validate_pca_evidence') INTO v_expected;
 IF v_expected<>3 OR strpos(v_after,$expected$'pcaTiming'$expected$)=0 OR strpos(v_after,$expected$'pcaAvailable'$expected$)=0 OR v_after=v_before
 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_PCA_JOURNAL_PRECONDITION'; END IF;
 EXECUTE v_after;
END
$journal$;

NOTIFY pgrst,'reload schema';
COMMIT;
