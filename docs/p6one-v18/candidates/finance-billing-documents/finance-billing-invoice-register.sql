-- Official invoices and receivables share issued documents and the existing
-- bank allocation journal. Historical project periods remain separate.
BEGIN;
ALTER TABLE p6one_finance_period.collection_allocations
 ADD COLUMN issued_invoice_id uuid REFERENCES p6one_billing_drafts.issued_invoices(id),
 ALTER COLUMN period_id DROP NOT NULL,
 ALTER COLUMN project_id DROP NOT NULL,
 ADD CONSTRAINT finance_collection_allocation_source CHECK (
  (issued_invoice_id IS NULL AND period_id IS NOT NULL AND project_id IS NOT NULL)
  OR (issued_invoice_id IS NOT NULL AND period_id IS NULL AND project_id IS NULL));
CREATE INDEX collection_issued_invoice_scope ON p6one_finance_period.collection_allocations(organization_id,issued_invoice_id)
 WHERE issued_invoice_id IS NOT NULL;
CREATE INDEX issued_invoice_register_cursor ON p6one_billing_drafts.issued_invoices(organization_id,issued_at DESC,id DESC);

DO $precondition$
DECLARE
 v_before text:=pg_get_functiondef('p6one_billing_drafts.invoice_bdf_source(uuid,text,text,text)'::regprocedure);
 v_after text;
BEGIN
 v_after:=replace(v_before,$old$  OR p6one_billing_drafts.billing_action_allowed(p_tenant,p_action) IS NOT TRUE$old$,
 $new$  OR (CASE WHEN p_action='collect'
    THEN public.p6one_authorize(p_tenant,'finance','READ','finance.collections',NULL) IS NOT TRUE
    ELSE p6one_billing_drafts.billing_action_allowed(p_tenant,p_action) IS NOT TRUE END)$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_INVOICE_REGISTER_PRECONDITION'; END IF;
 EXECUTE v_after;
 v_before:=pg_get_functiondef('p6one_billing_drafts.invoice_command(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb)'::regprocedure);
 v_after:=replace(v_before,$old$  IF NOT FOUND OR EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices$old$,
 $new$  IF FOUND AND EXISTS (SELECT FROM p6one_finance_period.collection_allocations
    WHERE organization_id=p_tenant AND issued_invoice_id=v_original.id)
   THEN RAISE EXCEPTION 'BILLING_INVOICE_CREDIT_REQUIRES_REFUND_REVIEW' USING ERRCODE='PT409'; END IF;
  IF NOT FOUND OR EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices$new$);
 IF v_after=v_before THEN RAISE EXCEPTION 'BILLING_INVOICE_REGISTER_PRECONDITION'; END IF;
 EXECUTE v_after;
END
$precondition$;

CREATE FUNCTION p6one_billing_drafts.invoice_projection(p_tenant uuid,p_invoice uuid,p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_invoice p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_source jsonb;
 v_collected bigint;
 v_credit bigint;
BEGIN
 SELECT * INTO v_invoice FROM p6one_billing_drafts.issued_invoices WHERE organization_id=p_tenant AND id=p_invoice;
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_INVOICE_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 v_source:=p6one_billing_drafts.invoice_bdf_source(p_tenant,v_invoice.bdf_reference,'READ',
   CASE WHEN p_mode='collections' THEN 'collect' ELSE 'view' END);
 SELECT coalesce(sum((amount*100)::bigint),0) INTO v_collected FROM p6one_finance_period.collection_allocations
  WHERE organization_id=p_tenant AND issued_invoice_id=v_invoice.id;
 SELECT coalesce(sum((snapshot->>'totalCents')::bigint),0) INTO v_credit FROM p6one_billing_drafts.issued_invoices
  WHERE organization_id=p_tenant AND corrects_id=v_invoice.id;
 RETURN jsonb_build_object('id',v_invoice.id,'reference',v_invoice.reference,'kind',v_invoice.kind,
  'bdfReference',v_invoice.bdf_reference,'correctsReference',v_invoice.snapshot->'correctsReference',
  'clientName',v_invoice.snapshot->'customerName','currency',v_invoice.snapshot->'currency',
  'netCents',v_invoice.snapshot->'netCents','taxCents',v_invoice.snapshot->'taxCents','totalCents',v_invoice.snapshot->'totalCents',
  'issuedAt',v_invoice.issued_at,'dueOn',v_invoice.snapshot->'dueOn','collectedCents',v_collected,
  'creditCents',v_credit,'outstandingCents',CASE WHEN v_invoice.kind IN ('invoice','deposit')
   THEN greatest(0,(v_invoice.snapshot->>'totalCents')::bigint+v_credit-v_collected) END,
  'blReferences',(SELECT coalesce(jsonb_agg(DISTINCT allocation->>'blReference'),'[]'::jsonb)
    FROM jsonb_array_elements(v_source->'blAllocations') allocation));
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.invoice_projection(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_billing_invoice_register(
 p_tenant uuid,p_mode text,p_project uuid DEFAULT NULL,p_after uuid DEFAULT NULL,p_start date DEFAULT NULL,
 p_end date DEFAULT NULL,p_limit integer DEFAULT 25,
 p_reference text DEFAULT NULL,p_currency text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off SET timezone='UTC' AS $body$
DECLARE
 v_after timestamptz;
 v_row record;
 v_item jsonb;
 v_items jsonb:='[]'::jsonb;
 v_next uuid;
 v_scanned integer:=0;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
  OR (CASE WHEN p_mode='collections'
   THEN public.p6one_authorize(p_tenant,'finance','READ','finance.collections',NULL) IS NOT TRUE
   ELSE p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS NOT TRUE END)
 THEN RAISE EXCEPTION 'BILLING_INVOICE_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_mode IS NULL OR p_mode NOT IN ('billing','collections') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
  OR p_end<=p_start OR (p_reference IS NOT NULL AND p_reference !~ '^FAC-[1-9][0-9]{3}-[0-9]{3,10}$')
  OR (p_currency IS NOT NULL AND p_currency !~ '^[A-Z]{3}$')
 THEN RAISE EXCEPTION 'BILLING_INVOICE_REGISTER_INVALID' USING ERRCODE='22023'; END IF;
 IF p_after IS NOT NULL THEN
  PERFORM p6one_billing_drafts.invoice_projection(p_tenant,p_after,p_mode);
  SELECT issued_at INTO STRICT v_after FROM p6one_billing_drafts.issued_invoices
   WHERE organization_id=p_tenant AND id=p_after;
 END IF;
 FOR v_row IN SELECT invoice.id FROM p6one_billing_drafts.issued_invoices invoice
  JOIN p6one_billing_drafts.issued_snapshots source
    ON source.organization_id=invoice.organization_id AND source.reference=invoice.bdf_reference
  WHERE invoice.organization_id=p_tenant
   AND (p_reference IS NULL OR invoice.reference=p_reference)
   AND (p_currency IS NULL OR invoice.snapshot->>'currency'=p_currency)
   AND (p_mode='billing' OR invoice.kind IN ('deposit','invoice'))
   AND (p_start IS NULL OR invoice.issued_at>=p_start)
   AND (p_end IS NULL OR invoice.issued_at<p_end)
   AND (p_after IS NULL OR (invoice.issued_at,invoice.id)<(v_after,p_after))
   AND (p_project IS NULL OR EXISTS (SELECT FROM jsonb_array_elements(source.snapshot->'lines') line
    WHERE coalesce(line->>'projectId',CASE WHEN (source.snapshot->>'lineProjectsStored')::boolean IS NOT TRUE
      THEN source.snapshot->>'projectId' END)=p_project::text))
  ORDER BY invoice.issued_at DESC,invoice.id DESC LIMIT 501
  LOOP
   v_scanned:=v_scanned+1;
   IF v_scanned>500 THEN RAISE EXCEPTION 'BILLING_INVOICE_REGISTER_COVERAGE_LIMIT' USING ERRCODE='54000'; END IF;
   BEGIN
    v_item:=p6one_billing_drafts.invoice_projection(p_tenant,v_row.id,p_mode);
   EXCEPTION WHEN insufficient_privilege THEN CONTINUE;
   END;
   IF jsonb_array_length(v_items)=p_limit THEN
    RETURN jsonb_build_object('organizationId',p_tenant,'mode',p_mode,'rows',v_items,'nextAfter',v_next);
   END IF;
   v_items:=v_items||jsonb_build_array(v_item);
   v_next:=v_row.id;
  END LOOP;
 RETURN jsonb_build_object('organizationId',p_tenant,'mode',p_mode,'rows',v_items,'nextAfter',NULL);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_invoice_register(uuid,text,uuid,uuid,date,date,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_invoice_register(uuid,text,uuid,uuid,date,date,integer,text,text) TO authenticated;

-- Same collection allocation ledger and proof uniqueness as legacy periods,
-- keyed instead to the immutable official invoice.
CREATE FUNCTION public.p6one_finance_collection_allocation(
 p_tenant uuid,p_issued_invoice uuid,p_command uuid,p_amount numeric,p_booked_on date,
 p_statement_reference text,p_evidence_version uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off SET timezone='UTC' AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_invoice p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_prior p6one_finance_period.collection_allocations%ROWTYPE;
 v_projection jsonb;
 v_max numeric(14,2);
 v_amount numeric(14,2);
 v_currency text;
 v_collected numeric(14,2);
 v_reference text:=nullif(btrim(p_statement_reference),'');
 v_audit bigint;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF v_actor IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','WRITE','tenant',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','WRITE','finance.collections',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','WRITE','finance.cash',NULL) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'documents','READ','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_INVOICE_COLLECTION_DENIED' USING ERRCODE='42501'; END IF;
 IF p_issued_invoice IS NULL OR p_command IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount>=1000000000000
  OR scale(p_amount)>2 OR p_booked_on IS NULL OR p_booked_on>current_date OR p_evidence_version IS NULL
  OR v_reference IS NULL OR v_reference !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$'
 THEN RAISE EXCEPTION 'BILLING_INVOICE_COLLECTION_INVALID' USING ERRCODE='22023'; END IF;
 v_amount:=p_amount;
 SELECT * INTO v_invoice FROM p6one_billing_drafts.issued_invoices WHERE organization_id=p_tenant AND id=p_issued_invoice
   AND kind IN ('invoice','deposit');
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_INVOICE_COLLECTION_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant);
 PERFORM FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND reference=v_invoice.bdf_reference FOR UPDATE;
 PERFORM p6one_billing_drafts.invoice_bdf_source(p_tenant,v_invoice.bdf_reference,'WRITE','collect');
 v_projection:=p6one_billing_drafts.invoice_projection(p_tenant,p_issued_invoice,'collections');
 SELECT * INTO v_prior FROM p6one_finance_period.collection_allocations WHERE organization_id=p_tenant AND command_id=p_command;
 IF FOUND THEN
  IF (v_prior.actor_id,v_prior.issued_invoice_id,v_prior.amount,v_prior.booked_on,v_prior.statement_reference,v_prior.evidence_version_id)
    IS DISTINCT FROM (v_actor,p_issued_invoice,v_amount,p_booked_on,v_reference,p_evidence_version)
   THEN RAISE EXCEPTION 'BILLING_INVOICE_COLLECTION_CONFLICT' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('invoiceId',p_issued_invoice,'reference',v_invoice.reference,'auditId',v_prior.audit_id,
   'collectedCents',v_projection->'collectedCents','outstandingCents',v_projection->'outstandingCents');
 END IF;
 PERFORM p6one_finance_closure.assert_project_period_open(p_tenant,p_booked_on,p_booked_on);
 v_max:=(v_projection->>'outstandingCents')::numeric/100;
 v_currency:=v_projection->>'currency';
 IF p_booked_on<v_invoice.issued_at::date OR v_amount>v_max
 THEN RAISE EXCEPTION 'BILLING_INVOICE_COLLECTION_CONFLICT' USING ERRCODE='PT409'; END IF;
 IF NOT EXISTS (
   SELECT FROM public.document_versions v
   JOIN public.platform_document_catalog d ON d.id=v.document_id AND d.organization_id=v.organization_id
   JOIN storage.objects o ON o.bucket_id='p6one-demo360-private'
    AND o.name=p6one_demo_ged.managed_version_path(p_tenant,d.id,v.id)
   JOIN storage.buckets b ON b.id=o.bucket_id AND b.public IS FALSE
   WHERE v.id=p_evidence_version AND v.organization_id=p_tenant AND v.status='ACTIVE' AND upper(v.classification)='INTERNAL'
    AND d.status='approved' AND d.archived_at IS NULL AND d.module_key='finance' AND d.category='bank_statement'
    AND d.source_reference=v_reference
    AND v.metadata->'bankReceipt'=jsonb_build_object('invoiceId',p_issued_invoice,'invoiceReference',v_invoice.reference,
      'bookedOn',p_booked_on,'amount',v_amount,'currency',v_currency)
    AND o.metadata->>'mimetype'='application/pdf'
    AND p6one_demo_ged.object_allowed(o.name,false) IS TRUE
    AND p6one_demo_ged.managed_version_veto(p_tenant,v.id,v_actor) IS FALSE
   FOR SHARE OF d,v,o
 ) THEN RAISE EXCEPTION 'BILLING_INVOICE_COLLECTION_EVIDENCE_DENIED' USING ERRCODE='42501'; END IF;
 v_collected:=(v_projection->>'collectedCents')::numeric/100+v_amount;
 INSERT INTO public.canonical_audit_events(organization_id,actor_user_id,action_key,target_type,target_id,result,metadata)
 VALUES(p_tenant,v_actor,'finance.collection.allocate','billing_invoice',p_issued_invoice,'success',
   jsonb_build_object('commandId',p_command,'invoiceReference',v_invoice.reference,
   'bookedOn',p_booked_on,'amount',v_amount,'currency',v_currency,'evidenceVersionId',p_evidence_version,'collected',v_collected))
 RETURNING id INTO v_audit;
 INSERT INTO p6one_finance_period.collection_allocations(organization_id,issued_invoice_id,command_id,actor_id,invoice_reference,
   invoice_on,booked_on,statement_reference,amount,currency,evidence_version_id,updated_at,applied_total,audit_id)
 VALUES(p_tenant,p_issued_invoice,p_command,v_actor,v_invoice.reference,v_invoice.issued_at::date,p_booked_on,v_reference,
   v_amount,v_currency,p_evidence_version,statement_timestamp(),v_collected,v_audit);
 RETURN jsonb_build_object('invoiceId',p_issued_invoice,'reference',v_invoice.reference,'auditId',v_audit,
  'collectedCents',(v_collected*100)::bigint,'outstandingCents',((v_max-v_amount)*100)::bigint);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,numeric,date,text,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_collection_allocation(uuid,uuid,uuid,numeric,date,text,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
