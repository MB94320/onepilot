-- Additive issue and retrieval of financial documents from exact frozen BdF lines.
BEGIN;

CREATE TABLE p6one_billing_drafts.issued_invoices (
 organization_id uuid NOT NULL,
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 bdf_reference text NOT NULL,
 kind text NOT NULL CHECK (kind IN ('invoice','deposit','credit')),
 reference text NOT NULL,
 corrects_id uuid REFERENCES p6one_billing_drafts.issued_invoices(id),
 command_id uuid NOT NULL,
 request jsonb NOT NULL,
 snapshot jsonb NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE (organization_id,reference),
 UNIQUE (organization_id,command_id),
 FOREIGN KEY (organization_id,bdf_reference)
   REFERENCES p6one_billing_drafts.issued_references(organization_id,reference),
 CHECK ((kind='credit')=(corrects_id IS NOT NULL))
);
CREATE UNIQUE INDEX billing_one_final_invoice_per_bdf ON p6one_billing_drafts.issued_invoices(organization_id,bdf_reference)
 WHERE kind='invoice';
CREATE UNIQUE INDEX billing_one_deposit_per_bdf ON p6one_billing_drafts.issued_invoices(organization_id,bdf_reference)
 WHERE kind='deposit';
CREATE UNIQUE INDEX billing_one_cancellation_per_invoice ON p6one_billing_drafts.issued_invoices(organization_id,corrects_id)
 WHERE kind='credit';
ALTER TABLE p6one_billing_drafts.issued_invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.issued_invoices FROM PUBLIC,anon,authenticated,service_role;

-- Historical period imports keep their previous values and numbering
-- schemes. Prevent manual claims on the newly reserved official series.
CREATE FUNCTION p6one_billing_drafts.reserve_official_invoice_reference()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
BEGIN
 IF NEW.invoice_reference ~* '^FAC-[1-9][0-9]{3}-[0-9]{3,10}$'
  AND (TG_OP='INSERT' OR NEW.invoice_reference IS DISTINCT FROM OLD.invoice_reference)
 THEN RAISE EXCEPTION 'BILLING_INVOICE_OFFICIAL_SERIES_RESERVED' USING ERRCODE='PT409'; END IF;
 RETURN NEW;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.reserve_official_invoice_reference() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER reserve_official_invoice_reference
 BEFORE INSERT OR UPDATE OF invoice_reference ON public.project_financial_periods
 FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.reserve_official_invoice_reference();

-- Extend the current canonical counter. Keep a single contiguous shared FAC
-- sequence for invoices, deposits, and credits. Read historical references.
ALTER TABLE p6one_delivery.counters DROP CONSTRAINT counters_entity_type_check;
ALTER TABLE p6one_delivery.counters
 ADD CONSTRAINT counters_entity_type_check CHECK (entity_type IN (
  'opportunity','project','quote','order','contract','document','deliverable','risk','audit','ncr','capa','req','bl','bdf','invoice')),
 ADD CONSTRAINT p6one_invoice_counter_prefix CHECK (
   (entity_type='invoice' AND prefix='FAC' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 2147483647)
   OR (entity_type<>'invoice' AND prefix<>'FAC'));
ALTER TABLE p6one_delivery.number_policies
 ADD CONSTRAINT p6one_invoice_prefix_reserved CHECK (prefix<>'FAC');

DO $precondition$
DECLARE
 v_before text:=pg_get_functiondef('p6one_delivery.next_number(uuid,text)'::regprocedure);
 v_after text;
BEGIN
 IF md5(v_before)<>'f60af3b7881543a6052ad343f95a27ca' THEN
  RAISE EXCEPTION 'BILLING_INVOICE_NUMBERING_PRECONDITION';
 END IF;
 v_after:=replace(v_before,$old$    WHEN 'document' THEN$old$,$new$    WHEN 'invoice' THEN
      prefix := 'FAC';
      reference_limit := p6one_billing_drafts.billing_reference_ceiling();
      source_relation := 'p6one_billing_drafts.issued_invoices';
      source_column := 'reference';
    WHEN 'document' THEN$new$);
 v_after:=replace(v_after,$old$  IF source_relation IS NOT NULL THEN$old$,$new$  IF p_entity='invoice' THEN
    SELECT coalesce(max(CASE WHEN length(suffix)<=10 THEN suffix::bigint ELSE 2147483648 END),0)
    INTO consumed
    FROM (
      SELECT substr(invoice_reference,length(head)+1) AS suffix
      FROM public.project_financial_periods
      CROSS JOIN (SELECT prefix||'-'||reference_year||'-' AS head) key
      WHERE organization_id=p_tenant AND starts_with(invoice_reference,head)
       AND substr(invoice_reference,length(head)+1) ~ '^[0-9]+$'
    ) historical;
  END IF;
  IF source_relation IS NOT NULL THEN$new$);
 v_after:=replace(v_after,$old$p_entity IN ('bl','bdf');$old$,$new$p_entity IN ('bl','bdf','invoice');$new$);
 IF v_after=v_before OR strpos(v_after,'issued_invoices')=0 OR strpos(v_after,'historical')=0
 THEN RAISE EXCEPTION 'BILLING_INVOICE_NUMBERING_PRECONDITION'; END IF;
 EXECUTE v_after;
END
$precondition$;

CREATE FUNCTION p6one_billing_drafts.invoice_bdf_source(p_tenant uuid,p_bdf text,p_permission text,p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $body$
DECLARE
 v_source jsonb;
 v_draft uuid;
 v_client uuid;
 v_projects uuid[];
 v_orders uuid[];
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR (auth.jwt()->>'aal') IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
  OR public.p6one_authorize(p_tenant,'finance',p_permission) IS NOT TRUE
  OR p6one_billing_drafts.billing_action_allowed(p_tenant,p_action) IS NOT TRUE
 THEN RAISE EXCEPTION 'BILLING_INVOICE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT receipt.draft_id,snap.snapshot INTO v_draft,v_source
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots snap USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.document_type='bdf' AND receipt.reference=p_bdf;
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_INVOICE_SOURCE_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 v_client:=(v_source->>'clientId')::uuid;
 SELECT coalesce(array_agg(DISTINCT project_id) FILTER (WHERE project_id IS NOT NULL),ARRAY[]::uuid[]),
  coalesce(array_agg(DISTINCT order_id) FILTER (WHERE order_id IS NOT NULL),ARRAY[]::uuid[])
 INTO v_projects,v_orders
 FROM (SELECT coalesce((line->>'projectId')::uuid,
            CASE WHEN (v_source->>'lineProjectsStored')::boolean IS NOT TRUE THEN (v_source->>'projectId')::uuid END) project_id,
           (line->>'orderId')::uuid order_id
       FROM jsonb_array_elements(v_source->'lines') line) objects;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) THEN
  IF p6one_billing_drafts.billing_objects_allowed(p_tenant,v_draft,p_permission) IS NOT TRUE
  THEN RAISE EXCEPTION 'BILLING_INVOICE_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 ELSIF p6one_billing_drafts.finance_billing_objects_allowed(p_tenant,p_permission,v_client,v_projects,v_orders) IS NOT TRUE THEN
  RAISE EXCEPTION 'BILLING_INVOICE_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 -- Source lines remain tied to an issued, allocated contract. Reject legacy
 -- or unallocated drafts instead of inventing missing product references.
 IF jsonb_typeof(v_source->'lines') IS DISTINCT FROM 'array'
  OR jsonb_array_length(v_source->'lines') NOT BETWEEN 1 AND 200
  OR jsonb_typeof(v_source->'blAllocations') IS DISTINCT FROM 'array'
  OR jsonb_array_length(v_source->'blAllocations')<>jsonb_array_length(v_source->'lines')
  OR EXISTS (SELECT FROM jsonb_array_elements(v_source->'lines') line
    WHERE coalesce(line->>'totalCents','') !~ '^[1-9][0-9]{0,12}$'
      OR line->>'orderLineId' IS NULL OR line->>'orderId' IS NULL)
 THEN RAISE EXCEPTION 'BILLING_INVOICE_UNVERIFIED_SOURCE' USING ERRCODE='22023'; END IF;
 RETURN v_source;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.invoice_bdf_source(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_billing_drafts.invoice_command(
 p_tenant uuid,p_bdf text,p_action text,p_kind text,p_command uuid,p_tax jsonb,
 p_deposit_basis_points integer,p_corrects text,p_due date,p_attestation text,p_expected_totals jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_source jsonb;
 v_original p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_deposit p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_issue p6one_billing_drafts.issued_invoices%ROWTYPE;
 v_request jsonb;
 v_lines jsonb;
 v_preview jsonb;
 v_net bigint;
 v_tax bigint;
 v_can_issue boolean:=false;
BEGIN
 IF p_action NOT IN ('read','preview','issue') OR p_action IS NULL
  OR p_bdf IS NULL OR p_bdf !~ '^BFA-[1-9][0-9]{3}-[0-9]{3,10}$'
 THEN RAISE EXCEPTION 'BILLING_INVOICE_INVALID' USING ERRCODE='22023'; END IF;
 v_source:=p6one_billing_drafts.invoice_bdf_source(p_tenant,p_bdf,'READ','view');
 IF p_action='read' THEN
  BEGIN
   PERFORM p6one_billing_drafts.invoice_bdf_source(p_tenant,p_bdf,'WRITE','issue');
   PERFORM p6one_billing_drafts.invoice_bdf_source(p_tenant,p_bdf,'APPROVE','issue');
   v_can_issue:=true;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  RETURN jsonb_build_object('bdfReference',p_bdf,'currency',v_source->'currency','canIssue',v_can_issue,
   'sourceLines',v_source->'lines','documents',(
   SELECT coalesce(jsonb_agg(snapshot ORDER BY issued_at,reference),'[]'::jsonb)
   FROM p6one_billing_drafts.issued_invoices WHERE organization_id=p_tenant AND bdf_reference=p_bdf));
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('invoice','deposit','credit')
  OR (p_action='issue' AND (p_command IS NULL OR jsonb_typeof(p_expected_totals) IS DISTINCT FROM 'array'))
  OR (p_kind='deposit' AND (p_deposit_basis_points IS NULL OR p_deposit_basis_points NOT BETWEEN 1 AND 9999))
  OR (p_kind<>'deposit' AND p_deposit_basis_points IS NOT NULL)
  OR (p_kind='credit' AND (p_corrects IS NULL OR p_tax IS NOT NULL OR p_due IS NOT NULL))
  OR (p_kind<>'credit' AND (p_corrects IS NOT NULL OR p_due IS NULL
     OR jsonb_typeof(p_tax) IS DISTINCT FROM 'array' OR octet_length(p_tax::text)>24000))
  OR p_attestation IS NULL OR length(btrim(p_attestation)) NOT BETWEEN 1 AND 500
 THEN RAISE EXCEPTION 'BILLING_INVOICE_INVALID' USING ERRCODE='22023'; END IF;

 IF p_action='issue' THEN
  -- Same source lock as BdF allocation. Rechecking authorization and state
  -- after taking it prevents stale rights and double consumption.
  PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant);
  PERFORM FROM p6one_billing_drafts.issued_references
   WHERE organization_id=p_tenant AND reference=p_bdf AND document_type='bdf' FOR UPDATE;
  PERFORM p6one_billing_drafts.invoice_bdf_source(p_tenant,p_bdf,'WRITE','issue');
  PERFORM p6one_billing_drafts.invoice_bdf_source(p_tenant,p_bdf,'APPROVE','issue');
 END IF;
 v_request:=jsonb_build_object('bdf',p_bdf,'kind',p_kind,'tax',p_tax,'deposit',p_deposit_basis_points,
   'corrects',p_corrects,'due',p_due,'attestation',btrim(p_attestation),'expectedTotals',p_expected_totals);
 IF p_action='issue' THEN
  SELECT * INTO v_issue FROM p6one_billing_drafts.issued_invoices
   WHERE organization_id=p_tenant AND command_id=p_command;
  IF FOUND THEN
   IF v_issue.request IS DISTINCT FROM v_request THEN RAISE EXCEPTION 'BILLING_INVOICE_COMMAND_CONFLICT' USING ERRCODE='PT409'; END IF;
   RETURN v_issue.snapshot;
  END IF;
  PERFORM p6one_finance_closure.assert_project_period_open(p_tenant,current_date,current_date);
 END IF;
 IF p_due<current_date THEN RAISE EXCEPTION 'BILLING_INVOICE_DUE_IN_PAST' USING ERRCODE='22023'; END IF;

 IF p_kind='credit' THEN
  SELECT * INTO v_original FROM p6one_billing_drafts.issued_invoices WHERE organization_id=p_tenant
    AND bdf_reference=p_bdf AND reference=p_corrects AND kind IN ('invoice','deposit');
  IF NOT FOUND OR EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices
    WHERE organization_id=p_tenant AND corrects_id=v_original.id)
   OR (v_original.kind='deposit' AND EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices
    WHERE organization_id=p_tenant AND bdf_reference=p_bdf AND kind='invoice'))
  THEN RAISE EXCEPTION 'BILLING_INVOICE_ALREADY_ISSUED' USING ERRCODE='PT409'; END IF;
  SELECT jsonb_agg(item || jsonb_build_object('netCents',-(item->>'netCents')::bigint,
   'taxCents',-(item->>'taxCents')::bigint,'totalCents',-(item->>'totalCents')::bigint) ORDER BY ord)
   INTO v_lines FROM jsonb_array_elements(v_original.snapshot->'lines') WITH ORDINALITY AS lines(item,ord);
 ELSE
  IF EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices
   WHERE organization_id=p_tenant AND bdf_reference=p_bdf AND (kind=p_kind OR kind='invoice'))
  THEN RAISE EXCEPTION 'BILLING_INVOICE_ALREADY_ISSUED' USING ERRCODE='PT409'; END IF;
  IF p_kind='invoice' THEN
   SELECT deposit.* INTO v_deposit FROM p6one_billing_drafts.issued_invoices deposit
   WHERE deposit.organization_id=p_tenant AND deposit.bdf_reference=p_bdf AND deposit.kind='deposit'
     AND NOT EXISTS (SELECT FROM p6one_billing_drafts.issued_invoices credit
       WHERE credit.organization_id=p_tenant AND credit.corrects_id=deposit.id);
  END IF;
  IF jsonb_array_length(p_tax)<>jsonb_array_length(v_source->'lines')
   OR EXISTS (SELECT FROM jsonb_array_elements(p_tax) item
     WHERE CASE WHEN jsonb_typeof(item)='number' AND (item#>>'{}') ~ '^(0|[1-9][0-9]{0,4})$'
                THEN (item#>>'{}')::integer>10000 ELSE true END)
  THEN RAISE EXCEPTION 'BILLING_INVOICE_TAX_INVALID' USING ERRCODE='22023'; END IF;
  IF v_deposit.id IS NOT NULL AND EXISTS (SELECT FROM jsonb_array_elements(v_deposit.snapshot->'lines') WITH ORDINALITY AS existing(item,ord)
     WHERE existing.item->'taxBasisPoints' IS DISTINCT FROM p_tax->(existing.ord::integer-1))
  THEN RAISE EXCEPTION 'BILLING_INVOICE_DEPOSIT_TAX_CONFLICT' USING ERRCODE='PT409'; END IF;
  SELECT jsonb_agg(source.item || jsonb_build_object('taxBasisPoints',tax_rate.bps,'netCents',amount.net,
   'taxCents',tax.amount,'totalCents',amount.net+tax.amount) ORDER BY source.ord) INTO v_lines
  FROM jsonb_array_elements(v_source->'lines') WITH ORDINALITY AS source(item,ord)
  CROSS JOIN LATERAL (SELECT (p_tax->>(source.ord::integer-1))::integer bps) tax_rate
  CROSS JOIN LATERAL (SELECT (source.item->>'totalCents')::bigint suggested,
   coalesce((v_deposit.snapshot->'lines'->(source.ord::integer-1)->>'netCents')::bigint,0) prior_net,
   coalesce((v_deposit.snapshot->'lines'->(source.ord::integer-1)->>'taxCents')::bigint,0) prior_tax) candidate
  CROSS JOIN LATERAL (SELECT CASE WHEN p_kind='deposit'
   THEN round(candidate.suggested::numeric*p_deposit_basis_points/10000)::bigint
   ELSE candidate.suggested-candidate.prior_net END net) amount
  CROSS JOIN LATERAL (SELECT CASE WHEN p_kind='deposit'
   THEN round(amount.net::numeric*tax_rate.bps/10000)::bigint
   ELSE round(candidate.suggested::numeric*tax_rate.bps/10000)::bigint-candidate.prior_tax END amount) tax;
 END IF;
 SELECT sum((line->>'netCents')::bigint),sum((line->>'taxCents')::bigint)
 INTO v_net,v_tax FROM jsonb_array_elements(v_lines) line;
 IF v_net IS NULL OR v_net=0 THEN RAISE EXCEPTION 'BILLING_INVOICE_EMPTY' USING ERRCODE='22023'; END IF;
 v_preview:=jsonb_build_object('kind',p_kind,'bdfReference',p_bdf,'clientId',v_source->'clientId',
  'customerName',v_source->'customerName','currency',v_source->'currency','lines',v_lines,
  'blAllocations',v_source->'blAllocations','netCents',v_net,'taxCents',v_tax,'totalCents',v_net+v_tax,
  'dueOn',p_due,'taxAttestation',btrim(p_attestation),'correctsReference',p_corrects,
  'depositReference',v_deposit.reference);
 IF p_action='preview' THEN RETURN v_preview; END IF;
 IF p_expected_totals IS DISTINCT FROM jsonb_build_array(v_net,v_tax,v_net+v_tax)
 THEN RAISE EXCEPTION 'BILLING_INVOICE_PREVIEW_CHANGED' USING ERRCODE='PT409'; END IF;
 v_issue.id:=gen_random_uuid();
 v_issue.issued_at:=statement_timestamp();
 v_issue.reference:=p6one_delivery.next_number(p_tenant,'invoice');
 v_preview:=v_preview||jsonb_build_object('id',v_issue.id,'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
 INSERT INTO p6one_billing_drafts.issued_invoices
  (organization_id,id,bdf_reference,kind,reference,corrects_id,command_id,request,snapshot,issued_at)
 VALUES(p_tenant,v_issue.id,p_bdf,p_kind,v_issue.reference,v_original.id,p_command,v_request,v_preview,v_issue.issued_at);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'billing_invoice.issue','billing_invoice',v_issue.id,'success',
   jsonb_build_object('kind',p_kind,'reference',v_issue.reference,'bdfReference',p_bdf,'correctsReference',p_corrects));
 RETURN v_preview;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.invoice_command(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.invoice_command(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb)
 TO authenticated;
CREATE FUNCTION public.p6one_billing_invoice(
 p_tenant uuid,p_bdf text,p_action text,p_kind text DEFAULT NULL,p_command uuid DEFAULT NULL,p_tax jsonb DEFAULT NULL,
 p_deposit_basis_points integer DEFAULT NULL,p_corrects text DEFAULT NULL,p_due date DEFAULT NULL,p_attestation text DEFAULT NULL,
 p_expected_totals jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.invoice_command(p_tenant,p_bdf,p_action,p_kind,p_command,p_tax,
  p_deposit_basis_points,p_corrects,p_due,p_attestation,p_expected_totals)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_invoice(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_invoice(uuid,text,text,text,uuid,jsonb,integer,text,date,text,jsonb)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
