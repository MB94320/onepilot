-- Additive candidate. Qualify against the approved DEMO clone before promotion.
-- Drafts carry UUIDs only. Issuance must extend the existing canonical allocator,
-- using BL/BFA per tenant/type/year. This candidate allocates no official number.
BEGIN;

CREATE SCHEMA p6one_billing_drafts;
REVOKE ALL ON SCHEMA p6one_billing_drafts FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_billing_drafts TO authenticated;

CREATE TABLE public.finance_billing_document_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  kind text NOT NULL CHECK (kind IN ('bl','bdf')),
  client_id uuid NOT NULL REFERENCES public.external_organizations(id),
  project_id uuid REFERENCES public.project_projects(id),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  period_start date,
  period_end date,
  customer_reference text NOT NULL DEFAULT '',
  observations text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (organization_id,id),
  CHECK (period_start IS NULL AND period_end IS NULL OR (
    period_start IS NOT NULL AND period_end IS NOT NULL AND period_end >= period_start))
);
CREATE INDEX p6one_billing_drafts_tenant_updated ON public.finance_billing_document_drafts (organization_id,updated_at DESC);

CREATE TABLE public.finance_billing_document_draft_lines (
  organization_id uuid NOT NULL,
  draft_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number BETWEEN 1 AND 200),
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 2000),
  order_id uuid REFERENCES public.commercial_documents(id),
  order_version_id uuid REFERENCES p6one_delivery.order_versions(id),
  order_line_id uuid,
  lot_label text NOT NULL DEFAULT '',
  deliverable_id uuid REFERENCES public.project_deliverables(id),
  quantity numeric(18,6) NOT NULL CHECK (quantity > 0 AND quantity <= 999999999999.999999),
  unit text NOT NULL CHECK (unit IN ('hour','day','unit','fixed','percent')),
  unit_price_excluding_tax numeric(18,6) NOT NULL CHECK (unit_price_excluding_tax BETWEEN 0 AND 999999999999.999999),
  total_excluding_tax numeric(16,2) GENERATED ALWAYS AS (
    round(quantity * unit_price_excluding_tax / CASE WHEN unit='percent' THEN 100 ELSE 1 END,2)
  ) STORED,
  PRIMARY KEY (organization_id,draft_id,line_number),
  FOREIGN KEY (organization_id,draft_id) REFERENCES public.finance_billing_document_drafts(organization_id,id),
  CHECK (order_id IS NOT NULL OR (order_version_id IS NULL AND order_line_id IS NULL)),
  CHECK (unit <> 'percent' OR quantity <= 100)
);
REVOKE ALL ON public.finance_billing_document_drafts, public.finance_billing_document_draft_lines
  FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.finance_billing_document_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_billing_document_draft_lines ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION p6one_billing_drafts.save(p_tenant uuid,p_id uuid,p_expected_version integer,p_draft jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_client uuid;
 v_project uuid;
 v_kind text;
 v_currency text;
 v_start date;
 v_end date;
 v_id uuid;
 v_version integer;
 v_action text := CASE WHEN p_id IS NULL THEN 'create' ELSE 'edit' END;
 v_line jsonb;
 v_line_number integer;
 v_order uuid;
 v_order_version uuid;
 v_order_line uuid;
 v_deliverable uuid;
 v_contract_lines jsonb;
 v_contract_line jsonb;
 v_lot text;
 v_total numeric;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','WRITE') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing',v_action) IS NOT TRUE THEN
   RAISE EXCEPTION 'BILLING_DRAFT_WRITE_DENIED' USING ERRCODE='42501';
 END IF;
 IF (p_id IS NULL) <> (p_expected_version IS NULL)
    OR jsonb_typeof(p_draft) IS DISTINCT FROM 'object' OR octet_length(p_draft::text)>1000000
    OR jsonb_typeof(p_draft->'lines') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'BILLING_DRAFT_INVALID' USING ERRCODE='22023';
 END IF;
 IF jsonb_array_length(p_draft->'lines') NOT BETWEEN 1 AND 200
    OR EXISTS (SELECT FROM jsonb_object_keys(p_draft) k WHERE k NOT IN
       ('kind','clientId','currency','projectId','periodStart','periodEnd','customerReference','observations','lines')) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_INVALID' USING ERRCODE='22023';
 END IF;
 v_kind := p_draft->>'kind';
 v_currency := p_draft->>'currency';
 v_client := nullif(p_draft->>'clientId','')::uuid;
 v_project := nullif(p_draft->>'projectId','')::uuid;
 v_start := nullif(p_draft->>'periodStart','')::date;
 v_end := nullif(p_draft->>'periodEnd','')::date;
 IF v_kind IS NULL OR v_kind NOT IN ('bl','bdf') OR v_currency IS NULL OR v_currency !~ '^[A-Z]{3}$'
    OR (v_start IS NULL) <> (v_end IS NULL) OR v_start IS NOT NULL AND
       (NOT isfinite(v_start) OR NOT isfinite(v_end) OR v_end<v_start)
    OR length(coalesce(p_draft->>'customerReference',''))>200 OR length(coalesce(p_draft->>'observations',''))>8000 THEN
   RAISE EXCEPTION 'BILLING_DRAFT_INVALID' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS (SELECT FROM public.external_organizations WHERE organization_id=p_tenant AND id=v_client)
    OR (v_project IS NOT NULL AND (
      public.p6one_authorize(p_tenant,'projects','READ','project',v_project) IS NOT TRUE
      OR NOT EXISTS (SELECT FROM public.project_projects
       WHERE organization_id=p_tenant AND id=v_project AND archived_at IS NULL AND currency=v_currency
         AND source_snapshot->>'third_party_id'=v_client::text)
    )) THEN RAISE EXCEPTION 'BILLING_DRAFT_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_id IS NULL THEN
   INSERT INTO public.finance_billing_document_drafts
    (organization_id,kind,client_id,project_id,currency,period_start,period_end,customer_reference,observations,created_by)
   VALUES (p_tenant,v_kind,v_client,v_project,v_currency,v_start,v_end,
    coalesce(p_draft->>'customerReference',''),coalesce(p_draft->>'observations',''),auth.uid())
   RETURNING id,version INTO v_id,v_version;
 ELSE
   -- Row/version lock prevents replacing edits from a concurrent request.
   UPDATE public.finance_billing_document_drafts SET
    project_id=v_project,period_start=v_start,period_end=v_end,
    customer_reference=coalesce(p_draft->>'customerReference',''),observations=coalesce(p_draft->>'observations',''),
    version=version+1,updated_at=statement_timestamp()
   WHERE organization_id=p_tenant AND id=p_id AND version=p_expected_version
     AND created_by=auth.uid() AND kind=v_kind AND client_id=v_client AND currency=v_currency
   RETURNING id,version INTO v_id,v_version;
   IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_CONFLICT' USING ERRCODE='PT409'; END IF;
   DELETE FROM public.finance_billing_document_draft_lines WHERE organization_id=p_tenant AND draft_id=v_id;
 END IF;

 FOR v_line,v_line_number IN SELECT value,ordinal::integer FROM jsonb_array_elements(p_draft->'lines') WITH ORDINALITY AS item(value,ordinal) LOOP
   IF jsonb_typeof(v_line) IS DISTINCT FROM 'object' THEN
     RAISE EXCEPTION 'BILLING_DRAFT_LINE_INVALID' USING ERRCODE='22023';
   END IF;
   IF EXISTS (SELECT FROM jsonb_object_keys(v_line) k WHERE k NOT IN
       ('description','quantity','unitPriceExcludingTax','unit','orderId','orderLineId','lotLabel','deliverableId'))
      OR coalesce(v_line->>'quantity','') !~ '^[0-9]{1,12}([.,][0-9]{1,6})?$'
      OR coalesce(v_line->>'unitPriceExcludingTax','') !~ '^[0-9]{1,12}([.,][0-9]{1,6})?$'
      OR length(coalesce(v_line->>'lotLabel',''))>200 THEN
     RAISE EXCEPTION 'BILLING_DRAFT_LINE_INVALID' USING ERRCODE='22023';
   END IF;
   v_order := nullif(v_line->>'orderId','')::uuid;
   v_order_line := nullif(v_line->>'orderLineId','')::uuid;
   v_deliverable := nullif(v_line->>'deliverableId','')::uuid;
   v_lot := coalesce(btrim(v_line->>'lotLabel'),'');
   v_order_version := NULL;
   IF v_order IS NULL AND v_order_line IS NOT NULL THEN
     RAISE EXCEPTION 'BILLING_ORDER_LINE_MISMATCH' USING ERRCODE='22023';
   END IF;
   IF v_order IS NOT NULL THEN
     SELECT version.id,version.lines INTO v_order_version,v_contract_lines
       FROM public.commercial_documents order_doc
       JOIN p6one_delivery.order_versions version ON version.order_id=order_doc.id AND version.organization_id=p_tenant
       JOIN p6one_delivery.costing_versions costing ON costing.id=version.costing_version_id AND costing.organization_id=p_tenant
      WHERE order_doc.id=v_order AND order_doc.organization_id=p_tenant AND order_doc.third_party_id=v_client
        AND order_doc.document_type='order' AND order_doc.status NOT IN ('ARCHIVED','REVOKED','SUSPENDED')
        AND version.status='PUBLISHED' AND costing.currency=v_currency
        AND public.p6one_authorize(p_tenant,'commerce','READ') IS TRUE
      ORDER BY version.version DESC LIMIT 1;
     IF v_order_version IS NULL THEN RAISE EXCEPTION 'BILLING_ORDER_UNVERIFIED' USING ERRCODE='42501'; END IF;
     IF v_order_line IS NOT NULL THEN
       SELECT value INTO v_contract_line FROM jsonb_array_elements(v_contract_lines)
         WHERE value->>'id'=v_order_line::text AND coalesce(value->>'status','PENDING')<>'CANCELLED';
       IF NOT FOUND OR (v_lot<>'' AND v_lot IS DISTINCT FROM v_contract_line->>'lot') THEN
         RAISE EXCEPTION 'BILLING_ORDER_LINE_MISMATCH' USING ERRCODE='22023';
       END IF;
       v_lot := coalesce(v_contract_line->>'lot','');
     ELSIF v_lot<>'' AND NOT EXISTS (SELECT FROM jsonb_array_elements(v_contract_lines) line WHERE line->>'lot'=v_lot) THEN
       RAISE EXCEPTION 'BILLING_ORDER_LOT_MISMATCH' USING ERRCODE='22023';
     END IF;
   END IF;
   IF v_deliverable IS NOT NULL AND (
      v_project IS NULL OR NOT EXISTS (SELECT FROM public.project_deliverables
       WHERE organization_id=p_tenant AND project_id=v_project AND id=v_deliverable AND archived_at IS NULL)
   ) THEN RAISE EXCEPTION 'BILLING_DRAFT_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

   INSERT INTO public.finance_billing_document_draft_lines
    (organization_id,draft_id,line_number,description,order_id,order_version_id,order_line_id,lot_label,
     deliverable_id,quantity,unit,unit_price_excluding_tax)
   VALUES
    (p_tenant,v_id,v_line_number,btrim(v_line->>'description'),v_order,v_order_version,v_order_line,v_lot,
     v_deliverable,replace(v_line->>'quantity',',','.')::numeric,v_line->>'unit',
     replace(v_line->>'unitPriceExcludingTax',',','.')::numeric);
 END LOOP;
 SELECT sum(total_excluding_tax) INTO v_total FROM public.finance_billing_document_draft_lines
   WHERE organization_id=p_tenant AND draft_id=v_id;
 IF v_total*100>9007199254740991 THEN
   RAISE EXCEPTION 'BILLING_DRAFT_TOTAL_OUT_OF_RANGE' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'billing_draft.'||v_action,'finance_billing_document_draft',v_id,'success',
   jsonb_build_object('kind',v_kind,'version',v_version));
 RETURN jsonb_build_object('id',v_id,'version',v_version);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.save(uuid,uuid,integer,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.save(uuid,uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_draft_save(p_tenant uuid,p_id uuid,p_expected_version integer,p_draft jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.save(p_tenant,p_id,p_expected_version,p_draft);
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_draft_save(uuid,uuid,integer,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_draft_save(uuid,uuid,integer,jsonb) TO authenticated;

-- Retain actor and tenant ownership on reload as well as mutation.
CREATE FUNCTION p6one_billing_drafts.get_draft(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft public.finance_billing_document_drafts%ROWTYPE;
 v_lines jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_id IS NULL OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR (p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE
      AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','create') IS NOT TRUE) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_READ_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_draft FROM public.finance_billing_document_drafts
  WHERE organization_id=p_tenant AND id=p_id AND created_by=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF (v_draft.project_id IS NOT NULL AND public.p6one_authorize(p_tenant,'projects','READ','project',v_draft.project_id) IS NOT TRUE)
   OR (public.p6one_authorize(p_tenant,'commerce','READ') IS NOT TRUE AND EXISTS (
       SELECT FROM public.finance_billing_document_draft_lines
       WHERE organization_id=p_tenant AND draft_id=p_id AND order_id IS NOT NULL)) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_READ_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'lineNumber',line_number,'description',description,'orderId',order_id,'orderLineId',order_line_id,
   'lotLabel',nullif(lot_label,''),'deliverableId',deliverable_id,'quantity',quantity::text,'unit',unit,
   'unitPriceExcludingTax',unit_price_excluding_tax::text,'totalCents',(total_excluding_tax*100)::bigint
 )) ORDER BY line_number) INTO v_lines
 FROM public.finance_billing_document_draft_lines WHERE organization_id=p_tenant AND draft_id=p_id;
 RETURN jsonb_strip_nulls(jsonb_build_object('id',v_draft.id,'version',v_draft.version,'kind',v_draft.kind,
   'clientId',v_draft.client_id,'currency',v_draft.currency,'projectId',v_draft.project_id,
   'periodStart',v_draft.period_start,'periodEnd',v_draft.period_end,'customerReference',v_draft.customer_reference,
   'observations',v_draft.observations,'lines',coalesce(v_lines,'[]'::jsonb)));
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.get_draft(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.get_draft(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_draft_get(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.get_draft(p_tenant,p_id);
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_draft_get(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_draft_get(uuid,uuid) TO authenticated;

COMMIT;
