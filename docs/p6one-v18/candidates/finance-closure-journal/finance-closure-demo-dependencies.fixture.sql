-- Extracted dependency signatures and bodies from DEMO metadata for isolated PostgreSQL.
-- Rows and related catalogue/authority adapters below are synthetic.
CREATE SCHEMA p6one_billing_drafts;
CREATE SCHEMA storage;
CREATE TABLE public.project_projects (id uuid PRIMARY KEY,organization_id uuid NOT NULL,archived_at timestamptz);
CREATE TABLE public.commercial_documents (id uuid PRIMARY KEY,organization_id uuid NOT NULL,document_type text NOT NULL);
CREATE TABLE public.external_organizations (id uuid PRIMARY KEY,organization_id uuid NOT NULL,roles text[]);
CREATE TABLE public.platform_document_catalog (
  id uuid PRIMARY KEY,organization_id uuid,module_key text,category text,source_reference text,status text,
  archived_at timestamptz,file_format text
);
CREATE TABLE public.document_versions (
  id uuid PRIMARY KEY,organization_id uuid,document_id uuid,version_number integer,metadata jsonb,status text
);
CREATE TABLE storage.buckets (id text PRIMARY KEY,public boolean);
CREATE TABLE storage.objects (id uuid PRIMARY KEY,bucket_id text,name text,updated_at timestamptz,version text,metadata jsonb);
CREATE TABLE p6one_billing_drafts.issued_references (
  organization_id uuid,reference text,document_type text,issued_at timestamptz,draft_id uuid,
  PRIMARY KEY (organization_id,reference)
);
CREATE TABLE p6one_billing_drafts.issued_snapshots (organization_id uuid,reference text,snapshot jsonb,PRIMARY KEY (organization_id,reference));
CREATE TABLE p6one_billing_drafts.bl_acceptances (
  organization_id uuid,bl_reference text,evidence_document_id uuid,evidence_version_id uuid,evidence_binding jsonb,
  accepted_on date,PRIMARY KEY (organization_id,bl_reference)
);
CREATE TABLE public.project_financial_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, project_id uuid NOT NULL,
  period_start date NOT NULL, period_end date NOT NULL CHECK (period_end>=period_start),
  baseline_budget numeric(16,2), production_amount numeric(16,2), earned_value numeric(16,2), actual_cost numeric(16,2),
  purchase_amount numeric(16,2),expense_amount numeric(16,2),forecast_production_amount numeric(16,2),
  forecast_cost_amount numeric(16,2),forecast_to_complete numeric(16,2),invoiced_amount numeric(16,2),
  forecast_invoice_amount numeric(16,2),payment_terms_days integer,invoice_reference text,invoice_date date,invoice_due_date date,
  collected_amount numeric(16,2),collection_status text,next_reminder_date date,forecast_collection_date date,
  collection_owner_name text,dispute_reason text,comment text,archived_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE (organization_id,project_id,period_start)
);
ALTER TABLE public.project_financial_periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_periods ON public.project_financial_periods TO authenticated
 USING (public.is_organization_member(organization_id)) WITH CHECK (public.is_organization_member(organization_id));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.project_financial_periods TO authenticated;

CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(p_tenant uuid,p_scope text,p_action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(p_tenant) AND p_scope IN ('finance.margins','finance.billing')
   AND p_action IN ('view','create','edit') AND current_setting('fixture.scope',true) IS DISTINCT FROM 'denied'
$$;

CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN public.is_organization_member($1) THEN 'member' END
$$;
CREATE FUNCTION public.p6_commerce_party_visible(uuid,uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION p6one_billing_drafts.valid_official_reference(text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1 ~ '^BL-[1-9][0-9]{3}-[0-9]{3}$' AND $2='bl'
$$;
CREATE FUNCTION p6one_billing_drafts.is_founder_tenant_mode(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND $2 IN ('view','approve')
  AND current_setting('fixture.billing',true) IS DISTINCT FROM 'denied'
$$;

CREATE OR REPLACE FUNCTION p6one_billing_drafts.read_accepted_bl_source(p_tenant uuid, p_reference text, p_approve boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_snapshot jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_reference IS NULL OR NOT p6one_billing_drafts.valid_official_reference(p_reference,'bl')
   OR public.is_organization_member(p_tenant) IS NOT TRUE
   OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
   OR (CASE WHEN p_approve THEN
       public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
       AND p6one_billing_drafts.billing_action_allowed(p_tenant,'approve') IS TRUE
      ELSE p6one_billing_drafts.billing_action_allowed(p_tenant,'view') IS TRUE END) IS NOT TRUE
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT frozen.snapshot || jsonb_build_object('issuedAt',receipt.issued_at) INTO v_snapshot
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots frozen USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl';
 IF v_snapshot IS NULL THEN RAISE EXCEPTION 'BL_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p6one_billing_drafts.is_founder_tenant_mode(p_tenant) AND NOT EXISTS (
   SELECT FROM p6one_billing_drafts.issued_references receipt
   WHERE receipt.organization_id=p_tenant AND receipt.reference=p_reference AND receipt.document_type='bl'
     AND p6one_billing_drafts.billing_objects_allowed(p_tenant,receipt.draft_id,CASE WHEN p_approve THEN 'APPROVE' ELSE 'READ' END)
 ) THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;

 IF NOT EXISTS (SELECT FROM public.external_organizations party
   WHERE party.organization_id=p_tenant AND party.id=(v_snapshot->>'clientId')::uuid
     AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,party.id,party.roles))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') item
     CROSS JOIN LATERAL (VALUES(coalesce(item->>'projectId',v_snapshot->>'projectId'))) project(id)
     WHERE project.id IS NOT NULL AND (
       public.p6one_authorize(p_tenant,'projects','READ','project',project.id::uuid) IS NOT TRUE
       OR public.p6one_authorize(p_tenant,'finance','READ','project',project.id::uuid) IS NOT TRUE
       OR (p_approve AND public.p6one_authorize(p_tenant,'finance','APPROVE','project',project.id::uuid) IS NOT TRUE)))
   OR EXISTS (SELECT FROM jsonb_array_elements(v_snapshot->'lines') line
       WHERE line ? 'orderId' AND public.p6one_authorize(p_tenant,'commerce','READ','contract',(line->>'orderId')::uuid) IS NOT TRUE)
 THEN RAISE EXCEPTION 'BL_ACCEPTANCE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_snapshot;
END
$function$;
CREATE OR REPLACE FUNCTION p6one_billing_drafts.bl_evidence_binding(p_tenant uuid, p_bl uuid, p_document uuid, p_version uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$
  SELECT jsonb_build_object('objectId',file.id,'objectUpdatedAt',file.updated_at,
      'objectVersion',to_jsonb(file)->>'version', 'path',file.name,'bucket',file.bucket_id,
      'documentVersion',version.version_number,'fileMetadata',file.metadata)
  FROM public.platform_document_catalog document
  JOIN public.document_versions version
    ON version.organization_id=document.organization_id AND version.document_id=document.id
  CROSS JOIN LATERAL regexp_match(version.metadata->>'privateFileReference',
      '^storage://([a-z0-9][a-z0-9-]{0,62})/(.+)$') AS binding(parts)
  JOIN storage.buckets bucket ON bucket.id=binding.parts[1] AND bucket.public IS FALSE
  JOIN storage.objects file ON file.bucket_id=bucket.id AND file.name=binding.parts[2]
  WHERE document.organization_id=p_tenant AND document.id=p_document AND version.id=p_version
    AND document.module_key='finance' AND document.category='bl_client_acceptance'
    AND document.source_reference=p_bl::text AND document.status='approved' AND document.archived_at IS NULL
    AND version.status='ACTIVE' AND upper(document.file_format)='PDF'
    AND file.name ~ ('^'||p_tenant::text||'/'||p_document::text||'/'||p_version::text||'/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$')
    AND file.metadata->>'mimetype'='application/pdf'
    AND CASE WHEN file.metadata->>'size' ~ '^[0-9]{1,15}$' THEN (file.metadata->>'size')::numeric>0 ELSE false END
  FOR SHARE OF document,version,file,bucket
$function$;
CREATE OR REPLACE FUNCTION p6one_finance_period.command(p_organization_id uuid, p_project_id uuid, p_operation text, p_period_start date, p_values jsonb, p_record_id uuid DEFAULT NULL::uuid, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
 SET row_security TO 'off'
 SET "TimeZone" TO 'UTC'
AS $function$
DECLARE
 current_row public.project_financial_periods%ROWTYPE;
 next_row public.project_financial_periods%ROWTYPE;
 field text;
 field_value jsonb;
 field_text text;
 field_scopes text[];
 required_scopes text[] := ARRAY[]::text[];
 required_scope text;
 action_key text;
 changed jsonb := '{}'::jsonb;
 business_error text;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_organization_id IS NULL OR p_project_id IS NULL OR public.is_organization_member(p_organization_id) IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'finance','WRITE') IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE THEN
  RAISE EXCEPTION 'FINANCE_WRITE_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_operation IS NULL OR p_operation NOT IN ('create','update') OR p_period_start IS NULL
    OR NOT isfinite(p_period_start) OR (p_operation='create' AND extract(day FROM p_period_start)<>1)
    OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR octet_length(p_values::text)>30000
    OR (p_operation='create' AND (p_values='{}' OR p_record_id IS NOT NULL OR p_expected_updated_at IS NOT NULL))
    OR (p_operation='update' AND (p_record_id IS NULL OR p_expected_updated_at IS NULL OR NOT isfinite(p_expected_updated_at))) THEN
  RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_REQUEST' USING ERRCODE='22023';
 END IF;
 PERFORM FROM public.project_projects WHERE organization_id=p_organization_id AND id=p_project_id AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_PROJECT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p_operation='update' THEN
  SELECT * INTO current_row FROM public.project_financial_periods WHERE organization_id=p_organization_id AND project_id=p_project_id
    AND id=p_record_id AND period_start=p_period_start AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_PERIOD_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  IF current_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN
   RAISE EXCEPTION 'FINANCE_PERIOD_CONFLICT' USING ERRCODE='PT409';
  END IF;
 END IF;

 FOR field,field_value IN SELECT key,value FROM jsonb_each(p_values) LOOP
  field_scopes := CASE
   WHEN field IN ('baseline_budget','production_amount','actual_cost','purchase_amount','expense_amount','forecast_production_amount',
       'forecast_cost_amount','forecast_to_complete') THEN ARRAY['finance.margins']
   WHEN field IN ('invoiced_amount','forecast_invoice_amount','payment_terms_days','invoice_reference','invoice_date','invoice_due_date')
       THEN ARRAY['finance.billing']
   WHEN field='collected_amount' THEN ARRAY['finance.cash','finance.collections']
   WHEN field IN ('collection_status','next_reminder_date','forecast_collection_date','collection_owner_name','dispute_reason','comment')
       THEN ARRAY['finance.collections']
   ELSE NULL END;
  IF field_scopes IS NULL THEN RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_REQUEST' USING ERRCODE='22023'; END IF;
  field_text := field_value #>> '{}';
  IF field IN ('baseline_budget','production_amount','actual_cost','purchase_amount','expense_amount','forecast_production_amount',
      'forecast_cost_amount','invoiced_amount','collected_amount','forecast_invoice_amount','forecast_to_complete') THEN
   IF jsonb_typeof(field_value)<>'number' THEN RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_MEASURE' USING ERRCODE='22023'; END IF;
   IF abs(round(field_text::numeric,2))>=100000000000000::numeric THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_MEASURE' USING ERRCODE='22023';
   END IF;
   IF field='forecast_to_complete' AND field_text::numeric<0 THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_ETC_REQUIRED' USING ERRCODE='22023';
   END IF;
   field_value := to_jsonb(round(field_text::numeric,2));
  ELSIF field='payment_terms_days' THEN
   IF jsonb_typeof(field_value)<>'number' THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_PAYMENT_TERMS' USING ERRCODE='22023';
   END IF;
   IF field_text::numeric NOT IN (0,30,45,60,90) THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_PAYMENT_TERMS' USING ERRCODE='22023';
   END IF;
   field_value := to_jsonb(field_text::numeric::integer);
  ELSIF field='collection_status' THEN
   IF jsonb_typeof(field_value)<>'string' OR field_text NOT IN ('not_due','due','reminded','promise_received','disputed','collected','written_off') THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_COLLECTION_STATUS' USING ERRCODE='22023';
   END IF;
  ELSIF field IN ('invoice_date','invoice_due_date','next_reminder_date','forecast_collection_date') THEN
   IF field_value<>'null' THEN
    IF jsonb_typeof(field_value)<>'string' OR field_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
     RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_DATE' USING ERRCODE='22023';
    END IF;
    BEGIN PERFORM field_text::date;
    EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
     RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_DATE' USING ERRCODE='22023';
    END;
   END IF;
  ELSE
   IF jsonb_typeof(field_value) NOT IN ('string','null')
      OR char_length(btrim(field_text))>(CASE WHEN field IN ('comment','dispute_reason') THEN 4000 ELSE 160 END) THEN
    RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_REQUEST' USING ERRCODE='22023';
   END IF;
   field_value := coalesce(to_jsonb(nullif(btrim(field_text),'')),'null'::jsonb);
  END IF;
  IF p_operation='create' OR (to_jsonb(current_row)->field) IS DISTINCT FROM field_value THEN
   changed := changed || jsonb_build_object(field,field_value);
   required_scopes := required_scopes || field_scopes;
  END IF;
 END LOOP;

 -- Recheck after acquiring the row lock so a queued writer cannot rely on an expired/revoked grant.
 PERFORM p6one_session_read.require_active(true);
 IF public.is_organization_member(p_organization_id) IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'finance','WRITE') IS NOT TRUE
    OR public.p6one_authorize(p_organization_id,'projects','READ','project',p_project_id) IS NOT TRUE THEN
  RAISE EXCEPTION 'FINANCE_WRITE_DENIED' USING ERRCODE='42501';
 END IF;
 IF changed='{}' THEN RETURN jsonb_build_object('id',current_row.id,'updatedAt',current_row.updated_at); END IF;
 action_key := CASE p_operation WHEN 'create' THEN 'create' ELSE 'edit' END;
 FOR required_scope IN SELECT DISTINCT unnest(required_scopes) LOOP
  IF p6one_finance_period.scope_allowed(p_organization_id,required_scope,action_key) IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_WRITE_DENIED' USING ERRCODE='42501';
  END IF;
 END LOOP;

 next_row := jsonb_populate_record(current_row,changed);
 IF p_operation='create' THEN
  -- These measured columns are NOT NULL with existing zero defaults in the 073 target schema.
  -- Optional dates/text are kept NULL and forecast_to_complete is required explicitly.
  IF next_row.forecast_to_complete IS NULL THEN RAISE EXCEPTION 'FINANCE_PERIOD_ETC_REQUIRED' USING ERRCODE='22023'; END IF;
  IF NOT (changed ? 'payment_terms_days') THEN RAISE EXCEPTION 'FINANCE_PERIOD_INVALID_PAYMENT_TERMS' USING ERRCODE='22023'; END IF;
 END IF;
 IF p_operation='create' OR changed ?| ARRAY['collection_status','invoice_reference','invoiced_amount','collected_amount','comment','dispute_reason'] THEN
  IF next_row.collection_status IN ('collected','written_off') THEN
   business_error := CASE WHEN nullif(btrim(next_row.invoice_reference),'') IS NULL THEN 'INVOICE_REFERENCE'
    WHEN next_row.invoiced_amount IS NULL OR next_row.invoiced_amount<=0 THEN 'INVOICE_AMOUNT'
    WHEN next_row.collected_amount IS NULL OR next_row.collected_amount<0 THEN 'COLLECTED_AMOUNT'
    WHEN next_row.collection_status='collected' AND next_row.collected_amount<next_row.invoiced_amount THEN 'COLLECTED_SHORTFALL'
    WHEN next_row.collection_status='written_off' AND next_row.collected_amount>=next_row.invoiced_amount THEN 'WRITEOFF_BALANCE'
    WHEN next_row.collection_status='written_off' AND coalesce(nullif(btrim(next_row.comment),''),nullif(btrim(next_row.dispute_reason),'')) IS NULL THEN 'WRITEOFF_REASON'
    END;
   IF business_error IS NOT NULL THEN RAISE EXCEPTION USING MESSAGE='FINANCE_PERIOD_CLOSURE_'||business_error,ERRCODE='22023'; END IF;
  END IF;
 END IF;
 IF p_operation='create' OR changed ?| ARRAY['invoice_reference','invoice_date','invoice_due_date','invoiced_amount','collected_amount'] THEN
  business_error := CASE WHEN next_row.invoice_date>(clock_timestamp() AT TIME ZONE 'UTC')::date THEN 'INVOICE_DATE_FUTURE'
   WHEN next_row.invoice_due_date<next_row.invoice_date THEN 'INVOICE_DUE_BEFORE_INVOICE'
   WHEN next_row.collected_amount<0 THEN 'PAYMENT_AMOUNT_NEGATIVE'
   WHEN next_row.collected_amount>0 AND nullif(btrim(next_row.invoice_reference),'') IS NULL THEN 'PAYMENT_INVOICE_REFERENCE'
   WHEN next_row.collected_amount>0 AND coalesce(next_row.invoiced_amount,0)<=0 THEN 'PAYMENT_INVOICE_AMOUNT' END;
  IF business_error IS NOT NULL THEN RAISE EXCEPTION USING MESSAGE='FINANCE_PERIOD_INTEGRITY_'||business_error,ERRCODE='22023'; END IF;
 END IF;

 IF p_operation='create' THEN
  INSERT INTO public.project_financial_periods (organization_id,project_id,period_start,period_end,baseline_budget,production_amount,
   earned_value,actual_cost,purchase_amount,expense_amount,forecast_production_amount,forecast_cost_amount,forecast_to_complete,
   invoiced_amount,forecast_invoice_amount,payment_terms_days,invoice_reference,invoice_date,invoice_due_date,collected_amount,
   collection_status,next_reminder_date,forecast_collection_date,collection_owner_name,dispute_reason,comment)
  VALUES (p_organization_id,p_project_id,p_period_start,(p_period_start+interval '1 month - 1 day')::date,
   coalesce(next_row.baseline_budget,0),coalesce(next_row.production_amount,0),coalesce(next_row.production_amount,0),
   coalesce(next_row.actual_cost,0),coalesce(next_row.purchase_amount,0),coalesce(next_row.expense_amount,0),
   coalesce(next_row.forecast_production_amount,0),coalesce(next_row.forecast_cost_amount,0),next_row.forecast_to_complete,
   coalesce(next_row.invoiced_amount,0),coalesce(next_row.forecast_invoice_amount,0),next_row.payment_terms_days,
   next_row.invoice_reference,next_row.invoice_date,next_row.invoice_due_date,coalesce(next_row.collected_amount,0),
   coalesce(next_row.collection_status,'not_due'),next_row.next_reminder_date,next_row.forecast_collection_date,
   next_row.collection_owner_name,next_row.dispute_reason,next_row.comment)
  RETURNING * INTO next_row;
 ELSE
  UPDATE public.project_financial_periods SET baseline_budget=next_row.baseline_budget,production_amount=next_row.production_amount,
   actual_cost=next_row.actual_cost,purchase_amount=next_row.purchase_amount,expense_amount=next_row.expense_amount,
   forecast_production_amount=next_row.forecast_production_amount,forecast_cost_amount=next_row.forecast_cost_amount,
   forecast_to_complete=next_row.forecast_to_complete,invoiced_amount=next_row.invoiced_amount,
   forecast_invoice_amount=next_row.forecast_invoice_amount,payment_terms_days=next_row.payment_terms_days,
   invoice_reference=next_row.invoice_reference,invoice_date=next_row.invoice_date,invoice_due_date=next_row.invoice_due_date,
   collected_amount=next_row.collected_amount,collection_status=next_row.collection_status,next_reminder_date=next_row.next_reminder_date,
   forecast_collection_date=next_row.forecast_collection_date,collection_owner_name=next_row.collection_owner_name,
   dispute_reason=next_row.dispute_reason,comment=next_row.comment
  WHERE id=p_record_id AND organization_id=p_organization_id AND project_id=p_project_id AND period_start=p_period_start
  RETURNING * INTO next_row;
 END IF;
 RETURN jsonb_build_object('id',next_row.id,'updatedAt',next_row.updated_at);
END;
$function$;

CREATE FUNCTION public.p6_finance_period_command(
  p_organization_id uuid,p_project_id uuid,p_operation text,p_period_start date,p_values jsonb,
  p_record_id uuid DEFAULT NULL,p_expected_updated_at timestamptz DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT p6one_finance_period.command(p_organization_id,p_project_id,p_operation,p_period_start,p_values,p_record_id,p_expected_updated_at);
$$;
GRANT USAGE ON SCHEMA p6one_finance_period TO authenticated;

INSERT INTO public.project_projects(id,organization_id) VALUES
 ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-000000000002');
INSERT INTO public.commercial_documents VALUES ('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000001','order');
INSERT INTO public.external_organizations VALUES ('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-000000000001',ARRAY['client']);
INSERT INTO p6one_billing_drafts.issued_references (organization_id,reference,document_type,issued_at,draft_id)
 VALUES ('00000000-0000-0000-0000-000000000001','BL-2026-001','bl','2026-12-29T10:00:00Z',
  '00000000-0000-0000-0000-000000000401');
INSERT INTO p6one_billing_drafts.issued_snapshots VALUES (
 '00000000-0000-0000-0000-000000000001','BL-2026-001',
 '{"id":"00000000-0000-0000-0000-000000000401","clientId":"00000000-0000-0000-0000-000000000301",
   "projectId":"00000000-0000-0000-0000-000000000101","currency":"EUR","periodStart":"2026-12-01","periodEnd":"2026-12-29",
   "lines":[{"lineNumber":1,"orderId":"00000000-0000-0000-0000-000000000201","orderLineId":"00000000-0000-0000-0000-000000000501",
    "quantity":"1","totalCents":15000}]}'::jsonb);
INSERT INTO public.platform_document_catalog VALUES (
 '00000000-0000-0000-0000-000000000601','00000000-0000-0000-0000-000000000001','finance','bl_client_acceptance',
 '00000000-0000-0000-0000-000000000401','approved',NULL,'PDF');
INSERT INTO public.document_versions VALUES (
 '00000000-0000-0000-0000-000000000701','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000601',1,
 '{"privateFileReference":"storage://finance-private/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000601/00000000-0000-0000-0000-000000000701/proof.pdf"}','ACTIVE');
INSERT INTO storage.buckets VALUES ('finance-private',false);
INSERT INTO storage.objects VALUES ('00000000-0000-0000-0000-000000000801','finance-private',
 '00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000601/00000000-0000-0000-0000-000000000701/proof.pdf',
 '2026-12-29T10:00:00Z','1','{"mimetype":"application/pdf","size":213}');
INSERT INTO p6one_billing_drafts.bl_acceptances
 SELECT '00000000-0000-0000-0000-000000000001','BL-2026-001','00000000-0000-0000-0000-000000000601',
   '00000000-0000-0000-0000-000000000701',
   p6one_billing_drafts.bl_evidence_binding('00000000-0000-0000-0000-000000000001',
     '00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000601','00000000-0000-0000-0000-000000000701'),
  '2026-12-30';
