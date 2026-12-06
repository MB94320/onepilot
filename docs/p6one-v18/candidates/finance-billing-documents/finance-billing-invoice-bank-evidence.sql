-- Reuse the bank proof reservation, storage and independent review workflow
-- for a specific issued invoice. Keep the existing period contract.
BEGIN;
CREATE FUNCTION p6one_finance_period.bank_evidence_invoice_scope(p_tenant uuid,p_invoice uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
BEGIN
 IF p_invoice IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RETURN false; END IF;
 RETURN p6one_billing_drafts.invoice_projection(p_tenant,p_invoice,'collections')->>'kind' IN ('invoice','deposit');
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_invoice_scope(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

DO $migration$
DECLARE
 v_before text;
 v_after text;
BEGIN
 v_before:=pg_get_functiondef('public.p6one_finance_bank_evidence_row(uuid,uuid,boolean)'::regprocedure);
 IF md5(v_before)<>'113f32e3c9789f14a3a5a72e55ede1bc' THEN RAISE EXCEPTION 'BANK_INVOICE_SCOPE_PRECONDITION'; END IF;
 v_after:=replace(v_before,$old$RETURN coalesce(p6one_finance_period.bank_evidence_scope(p_tenant,(v_receipt->>'projectId')::uuid)$old$,
 $new$RETURN coalesce((CASE WHEN v_receipt ? 'invoiceId'
  THEN p6one_finance_period.bank_evidence_invoice_scope(p_tenant,(v_receipt->>'invoiceId')::uuid)
  ELSE p6one_finance_period.bank_evidence_scope(p_tenant,(v_receipt->>'projectId')::uuid) END)$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BANK_INVOICE_SCOPE_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('public.p6one_finance_bank_evidence(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)'::regprocedure);
 IF md5(v_before)<>'7d1c3587b355327fe20a32731c8c92ab' THEN RAISE EXCEPTION 'BANK_INVOICE_INTAKE_PRECONDITION'; END IF;
 v_after:=replace(v_before,'public.p6one_finance_bank_evidence(','p6one_finance_period.bank_evidence_core(');
 v_after:=replace(v_after,'p_synthetic boolean DEFAULT false)','p_synthetic boolean DEFAULT false, p_invoice uuid DEFAULT NULL::uuid)');
 v_after:=replace(v_after,$old$ v_period public.project_financial_periods%ROWTYPE; v_currency text;$old$,$new$ v_period public.project_financial_periods%ROWTYPE; v_currency text;
 v_projection jsonb; v_invoice_reference text; v_invoice_date date; v_balance numeric;
 v_target uuid:=coalesce(p_invoice,p_period);
 v_target_type text:=CASE WHEN p_invoice IS NULL THEN 'project_financial_period' ELSE 'billing_invoice' END;$new$);
 v_after:=replace(v_after,$old$ IF p_tenant IS NULL OR p_project IS NULL OR p_period IS NULL OR
   p6one_finance_period.bank_evidence_scope(p_tenant,p_project) IS NOT TRUE$old$,$new$ IF p_tenant IS NULL OR (CASE WHEN p_invoice IS NULL THEN
   p_project IS NULL OR p_period IS NULL OR p6one_finance_period.bank_evidence_scope(p_tenant,p_project) IS NOT TRUE
  ELSE p_project IS NOT NULL OR p_period IS NOT NULL
   OR p6one_finance_period.bank_evidence_invoice_scope(p_tenant,p_invoice) IS NOT TRUE END)$new$);
 v_after:=replace(v_after,$old$  PERFORM 1 FROM public.project_financial_periods f WHERE f.organization_id=p_tenant AND f.project_id=p_project
   AND f.id=p_period AND f.archived_at IS NULL FOR SHARE;$old$,$new$  IF p_invoice IS NULL THEN
   PERFORM 1 FROM public.project_financial_periods f WHERE f.organization_id=p_tenant AND f.project_id=p_project
    AND f.id=p_period AND f.archived_at IS NULL FOR SHARE;
  END IF;$new$);
 v_after:=replace(v_after,$old$ SELECT f.* INTO v_period
 FROM public.project_financial_periods f JOIN public.project_projects p
   ON (p.organization_id,p.id)=(f.organization_id,f.project_id)
 WHERE f.organization_id=p_tenant AND f.project_id=p_project AND f.id=p_period AND f.archived_at IS NULL AND p.archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT c.currency INTO v_currency FROM public.project_projects c WHERE c.organization_id=p_tenant AND c.id=p_project;$old$,$new$ IF p_invoice IS NULL THEN
  SELECT f.* INTO v_period
  FROM public.project_financial_periods f JOIN public.project_projects p
    ON (p.organization_id,p.id)=(f.organization_id,f.project_id)
  WHERE f.organization_id=p_tenant AND f.project_id=p_project AND f.id=p_period AND f.archived_at IS NULL AND p.archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_BANK_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
  SELECT c.currency INTO v_currency FROM public.project_projects c WHERE c.organization_id=p_tenant AND c.id=p_project;
  v_invoice_reference:=v_period.invoice_reference;
  v_invoice_date:=v_period.invoice_date;
  IF v_period.collected_amount IS NOT NULL AND v_period.collected_amount>=0 AND coalesce(v_period.invoiced_amount,0)>0
     AND v_period.collection_status IS DISTINCT FROM 'written_off' THEN
   v_balance:=v_period.invoiced_amount-v_period.collected_amount;
  END IF;
 ELSE
  v_projection:=p6one_billing_drafts.invoice_projection(p_tenant,p_invoice,'collections');
  v_currency:=v_projection->>'currency';
  v_invoice_reference:=v_projection->>'reference';
  v_invoice_date:=(v_projection->>'issuedAt')::timestamptz::date;
  v_balance:=(v_projection->>'outstandingCents')::numeric/100;
 END IF;$new$);
 v_after:=replace(v_after,$old$   OR nullif(btrim(v_period.invoice_reference),'') IS NULL OR coalesce(v_currency,'') !~ '^[A-Z]{3}$'
   OR v_period.invoice_date IS NULL OR p_booked_on<v_period.invoice_date
   OR v_period.collected_amount IS NULL OR v_period.collected_amount<0 OR coalesce(v_period.invoiced_amount,0)<=0
   OR v_period.collection_status='written_off' OR p_amount>v_period.invoiced_amount-v_period.collected_amount$old$,$new$   OR nullif(btrim(v_invoice_reference),'') IS NULL OR coalesce(v_currency,'') !~ '^[A-Z]{3}$'
   OR v_invoice_date IS NULL OR p_booked_on<v_invoice_date OR v_balance IS NULL OR p_amount>v_balance$new$);
 v_after:=replace(v_after,$old$  v_expected:=jsonb_build_object('projectId',p_project,'periodId',p_period,'invoiceReference',v_period.invoice_reference,
   'bookedOn',p_booked_on,'amount',p_amount,'currency',v_currency);$old$,$new$  v_expected:=jsonb_build_object('invoiceReference',v_invoice_reference,
    'bookedOn',p_booked_on,'amount',p_amount,'currency',v_currency)
   || CASE WHEN p_invoice IS NULL THEN jsonb_build_object('projectId',p_project,'periodId',p_period)
     ELSE jsonb_build_object('invoiceId',p_invoice) END;$new$);
 v_after:=replace(v_after,$old$  IF v_version.metadata#>>'{bankReceipt,periodId}' IS DISTINCT FROM p_period::text
   OR v_version.metadata#>>'{bankReceipt,projectId}' IS DISTINCT FROM p_project::text$old$,$new$  IF v_version.metadata#>>'{bankReceipt,periodId}' IS DISTINCT FROM p_period::text
   OR v_version.metadata#>>'{bankReceipt,projectId}' IS DISTINCT FROM p_project::text
   OR v_version.metadata#>>'{bankReceipt,invoiceId}' IS DISTINCT FROM p_invoice::text$new$);
 v_after:=replace(v_after,$old$VALUES(v_actor,p_tenant,'finance.collection.evidence.reserve','project_financial_period',p_period,'success',$old$,
 $new$VALUES(v_actor,p_tenant,'finance.collection.evidence.reserve',v_target_type,v_target,'success',$new$);
 v_after:=replace(v_after,$old$    OR v_version.metadata#>>'{bankReceipt,invoiceReference}' IS DISTINCT FROM v_period.invoice_reference
    OR v_version.metadata#>>'{bankReceipt,currency}' IS DISTINCT FROM v_currency
    OR v_period.invoice_date IS NULL OR (v_version.metadata#>>'{bankReceipt,bookedOn}')::date<v_period.invoice_date$old$,
 $new$    OR v_version.metadata#>>'{bankReceipt,invoiceReference}' IS DISTINCT FROM v_invoice_reference
    OR v_version.metadata#>>'{bankReceipt,currency}' IS DISTINCT FROM v_currency
    OR v_invoice_date IS NULL OR (v_version.metadata#>>'{bankReceipt,bookedOn}')::date<v_invoice_date$new$);
 v_after:=replace(v_after,$old$VALUES(v_actor,p_tenant,'finance.collection.evidence.'||p_action,'project_financial_period',p_period,'success',$old$,
 $new$VALUES(v_actor,p_tenant,'finance.collection.evidence.'||p_action,v_target_type,v_target,'success',$new$);
 v_after:=replace(v_after,$old$   'canReview',v_review AND v_version.status='PENDING' AND v_object.id IS NOT NULL)
   || CASE WHEN v_version.status='PENDING'$old$,
 $new$   'canReview',v_review AND v_version.status='PENDING' AND v_object.id IS NOT NULL)
   || CASE WHEN p_invoice IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('invoiceId',p_invoice) END
   || CASE WHEN v_version.status='PENDING'$new$);
 IF v_after=v_before OR strpos(v_after,'bank_evidence_core')=0
  OR strpos(v_after,'bank_evidence_invoice_scope')=0 OR strpos(v_after,'v_balance:=')=0
  OR strpos(v_after,'p_invoice uuid DEFAULT NULL')=0 OR strpos(v_after,'{bankReceipt,invoiceId}')=0
  OR strpos(v_after,$expected$jsonb_build_object('invoiceId',p_invoice)$expected$)=0
  OR strpos(v_after,'IS DISTINCT FROM v_period.invoice_reference')<>0
 THEN RAISE EXCEPTION 'BANK_INVOICE_INTAKE_PRECONDITION'; END IF;
 EXECUTE v_after;

 v_before:=pg_get_functiondef('p6one_billing_drafts.invoice_projection(uuid,uuid,text)'::regprocedure);
 v_after:=replace(v_before,$old$ v_credit bigint;$old$,$new$ v_credit bigint;
 v_can_deposit boolean:=false;
 v_can_record boolean:=false;$new$);
 v_after:=replace(v_after,$old$ SELECT coalesce(sum((amount*100)::bigint),0) INTO v_collected$old$,
 $new$ IF p_mode='collections' AND v_invoice.kind IN ('invoice','deposit') THEN
  v_can_deposit:=public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS TRUE
    AND public.p6one_authorize(p_tenant,'documents','WRITE','tenant',NULL) IS TRUE;
  BEGIN
   IF public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS TRUE
    AND public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL) IS TRUE
    AND public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS TRUE THEN
    PERFORM p6one_billing_drafts.invoice_bdf_source(p_tenant,v_invoice.bdf_reference,'WRITE','collect');
    v_can_record:=true;
   END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
 END IF;
 SELECT coalesce(sum((amount*100)::bigint),0) INTO v_collected$new$);
 v_after:=replace(v_after,$old$  'issuedAt',v_invoice.issued_at,'dueOn',v_invoice.snapshot->'dueOn','collectedCents',v_collected,$old$,
 $new$  'issuedAt',v_invoice.issued_at,'dueOn',v_invoice.snapshot->'dueOn','collectedCents',v_collected,
   'canDeposit',v_can_deposit,'canRecord',v_can_record,$new$);
 IF v_after=v_before OR strpos(v_after,$expected$'canDeposit',v_can_deposit$expected$)=0
  THEN RAISE EXCEPTION 'BANK_INVOICE_PROJECTION_PRECONDITION'; END IF;
 EXECUTE v_after;
END
$migration$;

REVOKE ALL ON FUNCTION p6one_finance_period.bank_evidence_core(uuid,uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.p6one_finance_bank_evidence(
 p_tenant uuid,p_project uuid,p_period uuid,p_action text,p_reference text,p_amount numeric DEFAULT NULL,
 p_booked_on date DEFAULT NULL,p_command uuid DEFAULT NULL,p_version uuid DEFAULT NULL,
 p_object uuid DEFAULT NULL,p_uploaded_at timestamptz DEFAULT NULL,p_synthetic boolean DEFAULT false
) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $body$
 SELECT p6one_finance_period.bank_evidence_core(p_tenant,p_project,p_period,p_action,p_reference,p_amount,
   p_booked_on,p_command,p_version,p_object,p_uploaded_at,p_synthetic,NULL)
$body$;

CREATE FUNCTION public.p6one_finance_invoice_bank_evidence(
 p_tenant uuid,p_invoice uuid,p_action text,p_reference text,p_amount numeric DEFAULT NULL,
 p_booked_on date DEFAULT NULL,p_command uuid DEFAULT NULL,p_version uuid DEFAULT NULL,
 p_object uuid DEFAULT NULL,p_uploaded_at timestamptz DEFAULT NULL,p_synthetic boolean DEFAULT false
) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $body$
 SELECT CASE WHEN p_invoice IS NULL THEN NULL ELSE p6one_finance_period.bank_evidence_core(p_tenant,NULL,NULL,p_action,
   p_reference,p_amount,p_booked_on,p_command,p_version,p_object,p_uploaded_at,p_synthetic,p_invoice) END
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_invoice_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_invoice_bank_evidence(uuid,uuid,text,text,numeric,date,uuid,uuid,uuid,timestamptz,boolean)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
