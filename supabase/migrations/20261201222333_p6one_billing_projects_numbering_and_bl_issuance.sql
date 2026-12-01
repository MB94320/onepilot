BEGIN;
-- Qualification candidate. This is not a hosted migration.
-- Retains the AAL2, tenant, ownership and Finance checks of the active functions.
-- Legacy clients can read enriched drafts, but cannot overwrite line assignments.

ALTER TABLE public.finance_billing_document_drafts
  ADD COLUMN line_projects_v1 boolean;

ALTER TABLE public.finance_billing_document_draft_lines
  ADD COLUMN project_id uuid REFERENCES public.project_projects(id);

CREATE OR REPLACE FUNCTION p6one_billing_drafts.save(p_tenant uuid,p_id uuid,p_expected_version integer,p_draft jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_client uuid;
 v_project uuid;
 v_line_project uuid;
 v_line_projects boolean;
 v_stored_line_projects boolean;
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
       ('kind','clientId','currency','projectId','periodStart','periodEnd','customerReference','observations','lines','lineProjectsVersion')) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_INVALID' USING ERRCODE='22023';
 END IF;
 v_line_projects := p_draft->'lineProjectsVersion' IS NOT DISTINCT FROM '1'::jsonb;
 IF p_draft ? 'lineProjectsVersion' AND NOT v_line_projects THEN
   RAISE EXCEPTION 'BILLING_DRAFT_LINE_CONTRACT_INVALID' USING ERRCODE='22023';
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
    (organization_id,kind,client_id,project_id,currency,period_start,period_end,customer_reference,observations,created_by,line_projects_v1)
   VALUES (p_tenant,v_kind,v_client,v_project,v_currency,v_start,v_end,
    coalesce(p_draft->>'customerReference',''),coalesce(p_draft->>'observations',''),auth.uid(),v_line_projects)
   RETURNING id,version INTO v_id,v_version;
 ELSE
   -- Row/version lock prevents replacing edits from a concurrent request.
   UPDATE public.finance_billing_document_drafts SET
    project_id=v_project,period_start=v_start,period_end=v_end,
    line_projects_v1=v_line_projects OR coalesce(line_projects_v1,false),
    customer_reference=coalesce(p_draft->>'customerReference',''),observations=coalesce(p_draft->>'observations',''),
    version=version+1,updated_at=statement_timestamp()
   WHERE organization_id=p_tenant AND id=p_id AND version=p_expected_version
     AND created_by=auth.uid() AND kind=v_kind AND client_id=v_client AND currency=v_currency
   RETURNING id,version,line_projects_v1 INTO v_id,v_version,v_stored_line_projects;
   IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_CONFLICT' USING ERRCODE='PT409'; END IF;
   IF NOT v_line_projects AND (v_stored_line_projects IS TRUE OR EXISTS (
      SELECT FROM public.finance_billing_document_draft_lines
       WHERE organization_id=p_tenant AND draft_id=v_id AND project_id IS NOT NULL
   )) THEN RAISE EXCEPTION 'BILLING_DRAFT_CLIENT_UPGRADE_REQUIRED' USING ERRCODE='PT409'; END IF;
   DELETE FROM public.finance_billing_document_draft_lines WHERE organization_id=p_tenant AND draft_id=v_id;
 END IF;

 FOR v_line,v_line_number IN SELECT value,ordinal::integer FROM jsonb_array_elements(p_draft->'lines') WITH ORDINALITY AS item(value,ordinal) LOOP
   IF jsonb_typeof(v_line) IS DISTINCT FROM 'object' THEN
     RAISE EXCEPTION 'BILLING_DRAFT_LINE_INVALID' USING ERRCODE='22023';
   END IF;
   IF EXISTS (SELECT FROM jsonb_object_keys(v_line) k WHERE k NOT IN
       ('description','quantity','unitPriceExcludingTax','unit','orderId','orderLineId','lotLabel','deliverableId','projectId'))
      OR coalesce(v_line->>'quantity','') !~ '^[0-9]{1,12}([.,][0-9]{1,6})?$'
      OR coalesce(v_line->>'unitPriceExcludingTax','') !~ '^[0-9]{1,12}([.,][0-9]{1,6})?$'
      OR length(coalesce(v_line->>'lotLabel',''))>200 THEN
     RAISE EXCEPTION 'BILLING_DRAFT_LINE_INVALID' USING ERRCODE='22023';
   END IF;
   v_order := nullif(v_line->>'orderId','')::uuid;
   v_order_line := nullif(v_line->>'orderLineId','')::uuid;
   v_deliverable := nullif(v_line->>'deliverableId','')::uuid;
   IF v_line ? 'projectId' AND NOT v_line_projects THEN
     RAISE EXCEPTION 'BILLING_DRAFT_LINE_CONTRACT_INVALID' USING ERRCODE='22023';
   END IF;
   v_line_project := nullif(v_line->>'projectId','')::uuid;
   IF v_line_project IS NOT NULL AND (
      public.p6one_authorize(p_tenant,'projects','READ','project',v_line_project) IS NOT TRUE
      OR NOT EXISTS (SELECT FROM public.project_projects
       WHERE organization_id=p_tenant AND id=v_line_project AND archived_at IS NULL AND currency=v_currency
         AND source_snapshot->>'third_party_id'=v_client::text)
   ) THEN RAISE EXCEPTION 'BILLING_DRAFT_SCOPE_DENIED' USING ERRCODE='42501'; END IF;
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
   IF v_order IS NOT NULL AND v_line_project IS NOT NULL AND NOT EXISTS (
      SELECT FROM public.project_projects project
      JOIN p6one_delivery.order_versions contract_version
        ON contract_version.organization_id=project.organization_id
       AND contract_version.id::text=project.source_snapshot->>'order_version_id'
      WHERE project.organization_id=p_tenant AND project.id=v_line_project AND contract_version.order_id=v_order
   ) THEN RAISE EXCEPTION 'BILLING_DRAFT_PROJECT_ORDER_MISMATCH' USING ERRCODE='22023'; END IF;
   IF v_deliverable IS NOT NULL AND (
      coalesce(v_line_project,v_project) IS NULL OR NOT EXISTS (SELECT FROM public.project_deliverables
       WHERE organization_id=p_tenant AND project_id=coalesce(v_line_project,v_project) AND id=v_deliverable AND archived_at IS NULL)
   ) THEN RAISE EXCEPTION 'BILLING_DRAFT_SCOPE_DENIED' USING ERRCODE='42501'; END IF;

   INSERT INTO public.finance_billing_document_draft_lines
    (organization_id,draft_id,line_number,project_id,description,order_id,order_version_id,order_line_id,lot_label,
     deliverable_id,quantity,unit,unit_price_excluding_tax)
   VALUES
    (p_tenant,v_id,v_line_number,v_line_project,btrim(v_line->>'description'),v_order,v_order_version,v_order_line,v_lot,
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

CREATE OR REPLACE FUNCTION p6one_billing_drafts.get_draft(p_tenant uuid,p_id uuid)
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
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_NOT_FOUND_LINE_PROJECTS_V1' USING ERRCODE='P0002'; END IF;
 IF (v_draft.project_id IS NOT NULL AND public.p6one_authorize(p_tenant,'projects','READ','project',v_draft.project_id) IS NOT TRUE)
   OR (public.p6one_authorize(p_tenant,'commerce','READ') IS NOT TRUE AND EXISTS (
       SELECT FROM public.finance_billing_document_draft_lines
       WHERE organization_id=p_tenant AND draft_id=p_id AND order_id IS NOT NULL)) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_READ_DENIED' USING ERRCODE='42501';
 END IF;
 IF EXISTS (SELECT FROM public.finance_billing_document_draft_lines
     WHERE organization_id=p_tenant AND draft_id=p_id AND project_id IS NOT NULL
       AND public.p6one_authorize(p_tenant,'projects','READ','project',project_id) IS NOT TRUE)
 THEN RAISE EXCEPTION 'BILLING_DRAFT_READ_DENIED' USING ERRCODE='42501'; END IF;
 SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'lineNumber',line_number,'projectId',project_id,'description',description,'orderId',order_id,'orderLineId',order_line_id,
   'lotLabel',nullif(lot_label,''),'deliverableId',deliverable_id,'quantity',quantity::text,'unit',unit,
   'unitPriceExcludingTax',unit_price_excluding_tax::text,'totalCents',(total_excluding_tax*100)::bigint
 )) ORDER BY line_number) INTO v_lines
 FROM public.finance_billing_document_draft_lines WHERE organization_id=p_tenant AND draft_id=p_id;
 RETURN jsonb_strip_nulls(jsonb_build_object('id',v_draft.id,'version',v_draft.version,'kind',v_draft.kind,
   'clientId',v_draft.client_id,'currency',v_draft.currency,'projectId',v_draft.project_id,'lineProjectsVersion',1,
   'lineProjectsStored',coalesce(v_draft.line_projects_v1,false),
   'periodStart',v_draft.period_start,'periodEnd',v_draft.period_end,'customerReference',v_draft.customer_reference,
   'observations',v_draft.observations,'lines',coalesce(v_lines,'[]'::jsonb)));
END
$body$;

-- LOCAL CANDIDATE. Requires the qualified BL/BdF draft migration and the annual
-- three-digit canonical allocator. Does not publish an issuance command.

CREATE TABLE p6one_billing_drafts.issued_references (
  organization_id uuid NOT NULL,
  draft_id uuid NOT NULL,
  draft_version integer NOT NULL CHECK (draft_version > 0),
  document_type text NOT NULL CHECK (document_type IN ('bl','bdf')),
  reference text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id,reference),
  UNIQUE (organization_id,draft_id),
  FOREIGN KEY (organization_id,draft_id) REFERENCES public.finance_billing_document_drafts(organization_id,id),
  CHECK (reference ~ CASE document_type WHEN 'bl' THEN '^BL-[1-9][0-9]{3}-[0-9]{3}$' ELSE '^BFA-[1-9][0-9]{3}-[0-9]{3}$' END
    AND right(reference,3) <> '000')
);
ALTER TABLE p6one_billing_drafts.issued_references ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.issued_references FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE p6one_billing_drafts.issued_references IS
  'Authoritative immutable reference of an issued BL/BdF. Write only in the same transaction as the gated issuance, frozen version and audit. Cancelled references remain reserved.';

CREATE FUNCTION p6one_billing_drafts.keep_issued_reference()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $immutable$
BEGIN
  IF TG_OP='INSERT' THEN
    PERFORM 1 FROM public.finance_billing_document_drafts AS draft
    WHERE draft.organization_id=NEW.organization_id AND draft.id=NEW.draft_id
      AND draft.kind=NEW.document_type AND draft.version=NEW.draft_version
    FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ISSUED_REFERENCE_DRAFT_MISMATCH' USING ERRCODE='23514'; END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'BILLING_ISSUED_REFERENCE_IMMUTABLE' USING ERRCODE='23514';
END
$immutable$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.keep_issued_reference() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_keep_issued_billing_reference
BEFORE INSERT OR UPDATE OR DELETE ON p6one_billing_drafts.issued_references
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.keep_issued_reference();

DO $candidate$
DECLARE
  allocator regprocedure := 'p6one_delivery.next_number(uuid,text)'::regprocedure;
  original text := pg_get_functiondef(allocator);
  original_check text;
  entity_anchor constant text := $anchor$    WHEN 'document' THEN prefix := 'DOCUMENT'; source_relation := 'public.platform_document_catalog';$anchor$;
  branches constant text := $branch$    WHEN 'bl', 'bdf' THEN
      prefix := CASE p_entity WHEN 'bl' THEN 'BL' ELSE 'BFA' END;
      source_relation := 'p6one_billing_drafts.issued_references';
      source_column := 'reference';
      document_type := p_entity;
$branch$;
BEGIN
  IF original IS NULL
     OR position('NUMBERING_LIMIT_REACHED' IN original)=0
     OR position('quality-number:' IN original)=0
     OR position($check$lpad(issued::text,3,'0')$check$ IN original)=0
     OR position(entity_anchor IN original)=0
     OR has_function_privilege('anon',allocator,'EXECUTE')
     OR has_function_privilege('authenticated',allocator,'EXECUTE')
     OR has_function_privilege('service_role',allocator,'EXECUTE')
  THEN RAISE EXCEPTION 'BILLING_NUMBERING_ALLOCATOR_NOT_READY'; END IF;

  IF EXISTS (SELECT FROM p6one_delivery.counters WHERE prefix IN ('BL','BFA'))
     OR EXISTS (SELECT FROM p6one_delivery.number_policies WHERE prefix IN ('BL','BFA'))
  THEN RAISE EXCEPTION 'BILLING_NUMBERING_PREFIX_ALREADY_RESERVED'; END IF;

  SELECT pg_get_expr(conbin,conrelid) INTO original_check
  FROM pg_constraint
  WHERE conrelid='p6one_delivery.counters'::regclass
    AND conname='counters_entity_type_check' AND contype='c' AND convalidated;
  IF original_check IS NULL THEN RAISE EXCEPTION 'BILLING_NUMBERING_COUNTER_CONSTRAINT_NOT_READY'; END IF;
  ALTER TABLE p6one_delivery.counters DROP CONSTRAINT counters_entity_type_check;
  EXECUTE format('ALTER TABLE p6one_delivery.counters ADD CONSTRAINT counters_entity_type_check CHECK (entity_type IN (%L,%L) OR (%s))',
    'bl','bdf',original_check);

  -- BL and BFA are fixed Finance prefixes. Other configurable entities retain
  -- their policies and cannot begin a conflicting series after installation.
  ALTER TABLE p6one_delivery.counters ADD CONSTRAINT p6one_billing_counter_prefix_scope
    CHECK (CASE entity_type WHEN 'bl' THEN prefix='BL' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 999
       WHEN 'bdf' THEN prefix='BFA' AND year>0 AND padding=3 AND counter BETWEEN 1 AND 999
       ELSE prefix NOT IN ('BL','BFA') END);
  ALTER TABLE p6one_delivery.number_policies ADD CONSTRAINT p6one_billing_prefix_reserved
    CHECK (prefix NOT IN ('BL','BFA') AND entity_type NOT IN ('bl','bdf'));

  EXECUTE replace(original,entity_anchor,branches||entity_anchor);
END
$candidate$;

-- Local candidate. Requires line-projects and numbering candidates first.
-- This command issues a BL. A BdF needs a separate allocation against accepted
-- BL lines so it cannot consume a billable quantity twice.

CREATE TABLE p6one_billing_drafts.issued_snapshots (
  organization_id uuid NOT NULL,
  reference text NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object'),
  PRIMARY KEY (organization_id,reference),
  FOREIGN KEY (organization_id,reference)
    REFERENCES p6one_billing_drafts.issued_references(organization_id,reference)
);
ALTER TABLE p6one_billing_drafts.issued_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_billing_drafts.issued_snapshots FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_keep_issued_billing_snapshot
BEFORE UPDATE OR DELETE ON p6one_billing_drafts.issued_snapshots
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.keep_issued_reference();

-- Existing clients update the draft header before replacing the lines. This
-- guard also applies to the rollback build and never releases issued numbers.
CREATE FUNCTION p6one_billing_drafts.prevent_issued_draft_change()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $body$
BEGIN
 IF EXISTS (SELECT FROM p6one_billing_drafts.issued_references
    WHERE organization_id=OLD.organization_id AND draft_id=OLD.id) THEN
   RAISE EXCEPTION 'BILLING_DRAFT_ALREADY_ISSUED' USING ERRCODE='PT409';
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.prevent_issued_draft_change() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER p6one_issued_billing_draft_immutable
BEFORE UPDATE OR DELETE ON public.finance_billing_document_drafts
FOR EACH ROW EXECUTE FUNCTION p6one_billing_drafts.prevent_issued_draft_change();

CREATE FUNCTION p6one_billing_drafts.issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft public.finance_billing_document_drafts%ROWTYPE;
 v_source jsonb;
 v_lines jsonb;
 v_client text;
 v_issue p6one_billing_drafts.issued_references%ROWTYPE;
 v_snapshot jsonb;
BEGIN
 PERFORM p6one_session_read.require_active(true);
 IF p_tenant IS NULL OR p_id IS NULL OR p_expected_version IS NULL OR p_expected_version<1
    OR public.is_organization_member(p_tenant) IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','WRITE') IS NOT TRUE
    OR public.p6one_authorize(p_tenant,'finance','APPROVE') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS NOT TRUE THEN
   RAISE EXCEPTION 'BILLING_ISSUE_DENIED' USING ERRCODE='42501';
 END IF;

 SELECT * INTO v_draft FROM public.finance_billing_document_drafts
 WHERE organization_id=p_tenant AND id=p_id AND created_by=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_DRAFT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_draft.kind<>'bl' THEN RAISE EXCEPTION 'BILLING_ISSUE_BL_REQUIRED' USING ERRCODE='22023'; END IF;
 IF v_draft.version<>p_expected_version THEN RAISE EXCEPTION 'BILLING_DRAFT_CONFLICT' USING ERRCODE='PT409'; END IF;

 -- Check current permissions for all referenced projects and orders before
 -- returning or creating a receipt. A retry never reuses caller-supplied data.
 v_source := p6one_billing_drafts.get_draft(p_tenant,p_id);
 SELECT legal_name INTO v_client FROM public.external_organizations
 WHERE organization_id=p_tenant AND id=v_draft.client_id
   AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,id,roles);
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ISSUE_CUSTOMER_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_issue FROM p6one_billing_drafts.issued_references
 WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
   SELECT snapshot INTO STRICT v_snapshot FROM p6one_billing_drafts.issued_snapshots
   WHERE organization_id=p_tenant AND reference=v_issue.reference;
 ELSE
   SELECT jsonb_agg(item.value || jsonb_strip_nulls(jsonb_build_object(
      'projectCode',project.code,'orderReference',order_doc.reference)) ORDER BY item.ordinal)
   INTO v_lines
   FROM jsonb_array_elements(v_source->'lines') WITH ORDINALITY AS item(value,ordinal)
   LEFT JOIN public.project_projects project
     ON project.organization_id=p_tenant AND project.id=coalesce((item.value->>'projectId')::uuid,v_draft.project_id)
   LEFT JOIN public.commercial_documents order_doc
     ON order_doc.organization_id=p_tenant AND order_doc.id=(item.value->>'orderId')::uuid;
   IF v_lines IS NULL THEN RAISE EXCEPTION 'BILLING_ISSUE_NO_LINES' USING ERRCODE='22023'; END IF;
   INSERT INTO p6one_billing_drafts.issued_references(organization_id,draft_id,draft_version,document_type,reference)
    VALUES(p_tenant,p_id,p_expected_version,'bl',p6one_delivery.next_number(p_tenant,'bl'))
    RETURNING * INTO v_issue;
   v_snapshot := v_source || jsonb_build_object('lines',v_lines,'customerName',v_client);
   INSERT INTO p6one_billing_drafts.issued_snapshots(organization_id,reference,snapshot)
    VALUES(p_tenant,v_issue.reference,v_snapshot);
   INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
    VALUES(auth.uid(),p_tenant,'billing_draft.issue','finance_billing_document_draft',p_id,'success',
     jsonb_build_object('reference',v_issue.reference,'version',v_issue.draft_version,'kind','bl'));
 END IF;
 -- Return metadata only. The frozen snapshot is reserved for the subsequent PDF
 -- and GED command, which will authorize its own read and export scopes.
 RETURN jsonb_build_object('id',p_id,'version',v_issue.draft_version,
   'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.issue_bl(uuid,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.issue_bl(uuid,uuid,integer) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_issue_bl(p_tenant uuid,p_id uuid,p_expected_version integer)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.issue_bl(p_tenant,p_id,p_expected_version)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_issue_bl(uuid,uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_issue_bl(uuid,uuid,integer) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.read_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft jsonb;
 v_result jsonb;
BEGIN
 v_draft := p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF public.p6one_authorize(p_tenant,'finance','EXPORT') IS NOT TRUE
    OR p6one_finance_period.scope_allowed(p_tenant,'finance.billing','export') IS NOT TRUE
    OR NOT EXISTS (SELECT FROM public.external_organizations
      WHERE organization_id=p_tenant AND id=(v_draft->>'clientId')::uuid
        AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
        AND public.p6_commerce_party_visible(p_tenant,id,roles)) THEN
   RAISE EXCEPTION 'BILLING_ISSUE_EXPORT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT snap.snapshot || jsonb_build_object('reference',receipt.reference,'issuedAt',receipt.issued_at)
   INTO v_result
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots snap USING (organization_id,reference)
 WHERE receipt.organization_id=p_tenant AND receipt.draft_id=p_id AND receipt.document_type='bl';
 IF NOT FOUND THEN RAISE EXCEPTION 'BILLING_ISSUE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN v_result;
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.read_bl_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.read_bl_snapshot(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_snapshot(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.read_bl_snapshot(p_tenant,p_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_snapshot(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_snapshot(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_billing_drafts.bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_draft jsonb;
 v_issue p6one_billing_drafts.issued_references%ROWTYPE;
BEGIN
 v_draft := p6one_billing_drafts.get_draft(p_tenant,p_id);
 IF v_draft->>'kind'<>'bl' THEN RAISE EXCEPTION 'BILLING_ISSUE_BL_REQUIRED' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_issue FROM p6one_billing_drafts.issued_references WHERE organization_id=p_tenant AND draft_id=p_id;
 IF FOUND THEN
   RETURN jsonb_build_object('canIssue',false,'id',p_id,'version',v_issue.draft_version,
      'reference',v_issue.reference,'issuedAt',v_issue.issued_at);
 END IF;
 RETURN jsonb_build_object('canIssue',
   public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
   AND public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
   AND EXISTS (SELECT FROM public.external_organizations
      WHERE organization_id=p_tenant AND id=(v_draft->>'clientId')::uuid
        AND public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin','manager','member')
     AND public.p6_commerce_party_visible(p_tenant,id,roles))
   AND p6one_finance_period.scope_allowed(p_tenant,'finance.billing','edit') IS TRUE);
END
$body$;
REVOKE ALL ON FUNCTION p6one_billing_drafts.bl_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_billing_drafts.bl_issue_state(uuid,uuid) TO authenticated;

CREATE FUNCTION public.p6one_billing_document_bl_issue_state(p_tenant uuid,p_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $body$
 SELECT p6one_billing_drafts.bl_issue_state(p_tenant,p_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_billing_document_bl_issue_state(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_billing_document_bl_issue_state(uuid,uuid) TO authenticated;
COMMIT;
