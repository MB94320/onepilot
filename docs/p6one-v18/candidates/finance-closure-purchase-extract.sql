-- Supplier cut-off evidence. Only a separate, authorized attestation can feed the existing journal.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $check$
BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)')))
    IS DISTINCT FROM 'bf4184e07a454518d5f9a18a8e7391b5'
 OR to_regprocedure('p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid)') IS NULL
 OR to_regclass('public.external_organizations') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_CUTOFF_PREREQUISITES'; END IF;
END
$check$;

CREATE TABLE p6one_finance_closure.purchase_lines (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 closing_month date NOT NULL,
 source_reference text NOT NULL,
 source_line integer NOT NULL,
 kind text NOT NULL CHECK (kind IN ('FNP','CCA')),
 project_id uuid NOT NULL REFERENCES public.project_projects(id),
 supplier_id uuid NOT NULL REFERENCES public.external_organizations(id),
 currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
 source_payload jsonb NOT NULL,
 signed_minor_units bigint NOT NULL CHECK (signed_minor_units BETWEEN -9007199254740991 AND 9007199254740991 AND signed_minor_units<>0),
 manifest_document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id),
 manifest_version_id uuid NOT NULL REFERENCES public.document_versions(id),
 author_id uuid NOT NULL,
 author_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 attested_by uuid,
 attested_at timestamptz,
 PRIMARY KEY (organization_id,id),
 UNIQUE (organization_id,closing_month,source_reference,source_line),
 CHECK ((attested_by IS NULL)=(attested_at IS NULL) AND attested_by IS DISTINCT FROM author_id)
);
ALTER TABLE p6one_finance_closure.purchase_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.purchase_lines FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE p6one_finance_closure.journal_entries
 ADD COLUMN source_purchase_id uuid,
 ALTER COLUMN source_order_id DROP NOT NULL,
 ADD CONSTRAINT journal_purchase_source_fk FOREIGN KEY (organization_id,source_purchase_id)
  REFERENCES p6one_finance_closure.purchase_lines(organization_id,id),
 ADD CONSTRAINT journal_source_shape CHECK (
 (source_order_id IS NOT NULL AND source_purchase_id IS NULL) OR
 (source_order_id IS NULL AND source_purchase_id IS NOT NULL AND kind IN ('FNP','CCA')));

CREATE FUNCTION p6one_finance_closure.purchase_project_access(p_tenant uuid,p_project uuid,p_supplier uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT EXISTS(SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)
 AND EXISTS(SELECT FROM public.external_organizations s WHERE s.organization_id=p_tenant AND s.id=p_supplier
     AND s.status='ACTIVE' AND 'supplier'=ANY(s.roles))
 AND public.p6one_authorize(p_tenant,'finance',p_permission,'project',p_project) IS TRUE
 AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project) IS TRUE
 AND public.p6one_authorize(p_tenant,'commerce','READ','supplier',p_supplier) IS TRUE
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_project_access(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_proof(p_tenant uuid,p_document uuid,p_version uuid,p_category text,p_project uuid,p_supplier uuid,p_reference text,p_currency text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT EXISTS(SELECT FROM public.platform_document_catalog d
   JOIN public.document_versions v ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
   WHERE d.organization_id=p_tenant AND d.id=p_document AND v.id=p_version
    AND d.module_key='finance' AND d.category=p_category AND d.status='approved' AND d.archived_at IS NULL
    AND v.metadata#>>'{purchaseCutoff,projectId}'=p_project::text
    AND v.metadata#>>'{purchaseCutoff,supplierId}'=p_supplier::text
    AND v.metadata#>>'{purchaseCutoff,reference}'=p_reference
    AND v.metadata#>>'{purchaseCutoff,currency}'=p_currency)
 AND p6one_finance_closure.checklist_evidence_visible(p_tenant,p_document,p_version)
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_proof(uuid,uuid,uuid,text,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_amount(
 p_tenant uuid,p_month date,p_kind text,p_currency text,p_project uuid,p_supplier uuid,p_reference text,
 p_manifest uuid,p_manifest_version uuid,p_payload jsonb
) RETURNS bigint LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $body$
DECLARE x jsonb; v_start date; v_end date; v_on date; v_cut date:=(p_month+interval '1 month')::date;
 v_receipt numeric:=0; v_invoice numeric:=0; v_credit numeric:=0; v_minor bigint; v_amount numeric; v_type text;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('FNP','CCA') OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$' OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
    OR octet_length(p_payload::text)>32000 OR (SELECT count(*) FROM jsonb_object_keys(p_payload))<>4
    OR NOT (p_payload ?& ARRAY['coveredThrough','serviceStart','serviceEnd','evidence'])
    OR jsonb_typeof(p_payload->'evidence') IS DISTINCT FROM 'array'
    OR (p_payload->>'coveredThrough') IS DISTINCT FROM to_char(v_cut-1,'YYYY-MM-DD')
    OR (p_payload->>'serviceStart') IS NULL OR (p_payload->>'serviceEnd') IS NULL
    OR NOT pg_input_is_valid(p_payload->>'serviceStart','date') OR NOT pg_input_is_valid(p_payload->>'serviceEnd','date')
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_UNCOVERED' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_payload->'evidence') NOT BETWEEN 1 AND 30
    OR NOT p6one_finance_closure.purchase_proof(p_tenant,p_manifest,p_manifest_version,'purchase_extract',p_project,p_supplier,p_reference,p_currency)
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PROOF_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 v_start:=(p_payload->>'serviceStart')::date; v_end:=(p_payload->>'serviceEnd')::date;
 IF to_char(v_start,'YYYY-MM-DD')<>(p_payload->>'serviceStart') OR to_char(v_end,'YYYY-MM-DD')<>(p_payload->>'serviceEnd')
 OR v_start>v_end OR (p_kind='FNP' AND (v_end<p_month OR v_end>=v_cut)) OR (p_kind='CCA' AND v_start<v_cut)
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PERIOD_UNCOVERED' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT FROM jsonb_array_elements(p_payload->'evidence') e
   GROUP BY e->>'kind',e->>'reference' HAVING count(*)>1)
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_DUPLICATE_DOCUMENT' USING ERRCODE='22023'; END IF;
 FOR x IN SELECT * FROM jsonb_array_elements(p_payload->'evidence') LOOP
  IF jsonb_typeof(x) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(x))<>7
    OR NOT (x ?& ARRAY['kind','reference','date','currency','minorUnits','documentId','versionId'])
    OR x->>'kind' IS NULL OR x->>'kind' NOT IN ('receipt','invoice','credit')
    OR x->>'reference' IS NULL OR length(btrim(x->>'reference')) NOT BETWEEN 1 AND 120
    OR x->>'reference' ~ '[[:cntrl:]]' OR btrim(x->>'reference') IS DISTINCT FROM x->>'reference'
    OR x->>'currency' IS DISTINCT FROM p_currency
    OR x->>'date' IS NULL OR NOT pg_input_is_valid(x->>'date','date')
    OR x->>'minorUnits' IS NULL OR jsonb_typeof(x->'minorUnits') IS DISTINCT FROM 'number'
    OR (x->>'minorUnits') !~ '^[1-9][0-9]{0,15}$'
    OR x->>'documentId' IS NULL OR NOT pg_input_is_valid(x->>'documentId','uuid')
    OR x->>'versionId' IS NULL OR NOT pg_input_is_valid(x->>'versionId','uuid')
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_INVALID_EVIDENCE' USING ERRCODE='22023'; END IF;
  v_on:=(x->>'date')::date; v_type:=x->>'kind'; v_minor:=(x->>'minorUnits')::bigint;
  IF v_on>=v_cut OR to_char(v_on,'YYYY-MM-DD')<>x->>'date' OR
    (v_type='receipt' AND (p_kind<>'FNP' OR v_on<v_end))
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PERIOD_UNCOVERED' USING ERRCODE='22023'; END IF;
  IF NOT p6one_finance_closure.purchase_proof(p_tenant,(x->>'documentId')::uuid,(x->>'versionId')::uuid,
    CASE v_type WHEN 'receipt' THEN 'purchase_receipt' WHEN 'invoice' THEN 'supplier_invoice' ELSE 'supplier_credit' END,
    p_project,p_supplier,x->>'reference',p_currency)
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PROOF_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  CASE v_type
   WHEN 'receipt' THEN v_receipt:=v_receipt+v_minor;
   WHEN 'invoice' THEN v_invoice:=v_invoice+v_minor;
   WHEN 'credit' THEN v_credit:=v_credit+v_minor;
  END CASE;
 END LOOP;
 IF v_credit>v_invoice THEN RAISE EXCEPTION 'FINANCE_PURCHASE_UNCOVERED' USING ERRCODE='22023'; END IF;
 v_amount:=CASE p_kind WHEN 'FNP' THEN v_receipt-v_invoice+v_credit ELSE -v_invoice+v_credit END;
 IF (p_kind='FNP' AND v_amount<=0) OR (p_kind='CCA' AND v_amount>=0) OR abs(v_amount)>9007199254740991
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_NO_EXACT_ADJUSTMENT' USING ERRCODE='22023'; END IF;
 RETURN v_amount::bigint;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_amount(uuid,date,text,text,uuid,uuid,text,uuid,uuid,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION p6one_finance_closure.purchase_line_visible(p_line p6one_finance_closure.purchase_lines,p_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $body$
BEGIN
 IF NOT p6one_finance_closure.purchase_project_access(p_line.organization_id,p_line.project_id,p_line.supplier_id,p_permission)
 THEN RETURN false; END IF;
 RETURN p6one_finance_closure.purchase_amount(p_line.organization_id,p_line.closing_month,p_line.kind,p_line.currency,
  p_line.project_id,p_line.supplier_id,p_line.source_reference,p_line.manifest_document_id,p_line.manifest_version_id,p_line.source_payload)=p_line.signed_minor_units;
EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_line_visible(p6one_finance_closure.purchase_lines,text)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_journal_source(p_tenant uuid,p_order uuid,p_purchase uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT CASE WHEN p_purchase IS NULL THEN public.p6one_authorize(p_tenant,'commerce','READ','contract',p_order) IS TRUE
 ELSE EXISTS(SELECT FROM p6one_finance_closure.purchase_lines l WHERE l.organization_id=p_tenant AND l.id=p_purchase
     AND l.attested_at IS NOT NULL AND p6one_finance_closure.purchase_line_visible(l,p_permission)) END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_journal_source(uuid,uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.validate_purchase_evidence(
 p_tenant uuid,p_month date,p_kind text,p_reference text,p_line integer,p_version uuid,p_currency text,p_amount bigint
) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $body$
DECLARE l p6one_finance_closure.purchase_lines%ROWTYPE;
BEGIN
 SELECT * INTO l FROM p6one_finance_closure.purchase_lines
 WHERE (organization_id,closing_month,source_reference,source_line)=(p_tenant,p_month,p_reference,p_line)
   AND kind=p_kind AND attested_at IS NOT NULL;
 IF NOT FOUND OR NOT p6one_finance_closure.purchase_line_visible(l,'VALIDATE')
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_SOURCE_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 IF p_amount IS NOT NULL AND (p_amount IS DISTINCT FROM l.signed_minor_units
   OR p_version IS DISTINCT FROM l.manifest_version_id OR p_currency IS DISTINCT FROM l.currency)
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_STALE_SOURCE' USING ERRCODE='PT409'; END IF;
 RETURN jsonb_build_object('purchaseLineId',l.id,'projectId',l.project_id,'supplierId',l.supplier_id,
    'documentId',l.manifest_document_id,'documentVersionId',l.manifest_version_id,'currency',l.currency,
    'seenAt',l.attested_at,'signedMinorUnits',l.signed_minor_units,'maximumMinorUnits',abs(l.signed_minor_units),
    'periodStart',l.source_payload->'serviceStart','periodEnd',l.source_payload->'serviceEnd');
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.validate_purchase_evidence(uuid,date,text,text,integer,uuid,text,bigint)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.purchase_ingestion_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_ingestion_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_purchase_cutoff(p_tenant uuid,p_month date,p_action text,p_input jsonb DEFAULT NULL,p_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE l p6one_finance_closure.purchase_lines%ROWTYPE; v_actor uuid:=auth.uid(); v_permission text; v_result jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('list','prepare','attest') OR p_month IS NULL OR extract(day FROM p_month)<>1
 OR p_month<DATE '1900-01-01' OR p_month>=DATE '2199-12-01'
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_INVALID' USING ERRCODE='22023'; END IF;
 IF p_tenant IS NULL THEN RAISE EXCEPTION 'FINANCE_PURCHASE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action<>'list' AND NOT p6one_finance_closure.purchase_ingestion_enabled()
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_SOURCE_UNAVAILABLE' USING ERRCODE='42501'; END IF;
 IF p_action<>'list' THEN PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant); END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR p6one_session_read.require_active(true) IS NULL
 OR public.is_organization_member(p_tenant) IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
 OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action='list' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.reference,row."lineNumber"),'[]'::jsonb) INTO v_result
  FROM (SELECT candidate.id,candidate.kind,candidate.source_reference AS reference,candidate.source_line AS "lineNumber",candidate.currency,
    candidate.signed_minor_units AS "signedMinorUnits",candidate.manifest_document_id AS "documentId",candidate.manifest_version_id AS "versionId",
    project.code AS "projectCode",supplier.legal_name AS "supplierName",candidate.source_payload AS source,
    candidate.attested_at IS NOT NULL AS attested,
    EXISTS(SELECT FROM p6one_finance_closure.journal_entries j WHERE j.organization_id=p_tenant
      AND j.month=p_month AND j.source_purchase_id=candidate.id AND j.reverses_entry_id IS NULL) AS posted,
    candidate.attested_at IS NULL AND candidate.author_id<>v_actor AND p6one_finance_closure.purchase_ingestion_enabled()
     AND public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
     AND p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE
     AND p6one_finance_closure.purchase_line_visible(candidate,'APPROVE') AS "canAttest"
   FROM p6one_finance_closure.purchase_lines candidate
   JOIN public.project_projects project ON (project.organization_id,project.id)=(candidate.organization_id,candidate.project_id)
   JOIN public.external_organizations supplier ON (supplier.organization_id,supplier.id)=(candidate.organization_id,candidate.supplier_id)
   WHERE candidate.organization_id=p_tenant AND candidate.closing_month=p_month
   AND p6one_finance_closure.purchase_line_visible(candidate,'READ')
   ORDER BY candidate.source_reference,candidate.source_line LIMIT 101) row;
  RETURN jsonb_build_object('canPrepare',p6one_finance_closure.purchase_ingestion_enabled()
    AND public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
    AND p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE,'lines',v_result);
 END IF;
 v_permission:=CASE WHEN p_action='prepare' THEN 'WRITE' ELSE 'APPROVE' END;
 IF public.p6one_authorize(p_tenant,'finance',v_permission) IS NOT TRUE
 OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_DENIED' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT FROM p6one_finance_closure.journal_periods j WHERE j.organization_id=p_tenant AND j.month=p_month AND j.locked)
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_MONTH_LOCKED' USING ERRCODE='PT409'; END IF;
 IF p_action='prepare' THEN
  IF p_id IS NOT NULL OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' OR octet_length(p_input::text)>33000
  OR (SELECT count(*) FROM jsonb_object_keys(p_input))<>9
  OR NOT (p_input ?& ARRAY['kind','projectId','supplierId','currency','reference','lineNumber','documentId','versionId','source'])
  OR EXISTS(SELECT FROM unnest(ARRAY['projectId','supplierId','documentId','versionId']) k
   WHERE p_input->>k IS NULL OR NOT pg_input_is_valid(p_input->>k,'uuid'))
  OR p_input->>'reference' IS NULL OR length(p_input->>'reference') NOT BETWEEN 1 AND 120 OR p_input->>'reference' !~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
  OR p_input->>'lineNumber' IS NULL OR jsonb_typeof(p_input->'lineNumber') IS DISTINCT FROM 'number'
  OR p_input->>'lineNumber' !~ '^[1-9][0-9]{0,2}$' OR (p_input->>'lineNumber')::integer>200
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_INVALID' USING ERRCODE='22023'; END IF;
  IF NOT p6one_finance_closure.purchase_project_access(p_tenant,(p_input->>'projectId')::uuid,(p_input->>'supplierId')::uuid,'WRITE')
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_DENIED' USING ERRCODE='42501'; END IF;
  INSERT INTO p6one_finance_closure.purchase_lines(organization_id,closing_month,source_reference,source_line,kind,project_id,supplier_id,currency,
   source_payload,signed_minor_units,manifest_document_id,manifest_version_id,author_id)
  VALUES(p_tenant,p_month,p_input->>'reference',(p_input->>'lineNumber')::integer,p_input->>'kind',
   (p_input->>'projectId')::uuid,(p_input->>'supplierId')::uuid,p_input->>'currency',p_input->'source',
   p6one_finance_closure.purchase_amount(p_tenant,p_month,p_input->>'kind',p_input->>'currency',
    (p_input->>'projectId')::uuid,(p_input->>'supplierId')::uuid,p_input->>'reference',(p_input->>'documentId')::uuid,
    (p_input->>'versionId')::uuid,p_input->'source'),(p_input->>'documentId')::uuid,(p_input->>'versionId')::uuid,v_actor)
  ON CONFLICT(organization_id,closing_month,source_reference,source_line) DO NOTHING RETURNING * INTO l;
  IF NOT FOUND THEN
   SELECT * INTO l FROM p6one_finance_closure.purchase_lines WHERE
    (organization_id,closing_month,source_reference,source_line)=(p_tenant,p_month,p_input->>'reference',(p_input->>'lineNumber')::integer);
   IF (l.kind,l.project_id,l.supplier_id,l.currency,l.manifest_document_id,l.manifest_version_id,l.source_payload,l.author_id)
      IS DISTINCT FROM (p_input->>'kind',(p_input->>'projectId')::uuid,(p_input->>'supplierId')::uuid,p_input->>'currency',
       (p_input->>'documentId')::uuid,(p_input->>'versionId')::uuid,p_input->'source',v_actor)
   THEN RAISE EXCEPTION 'FINANCE_PURCHASE_SOURCE_CONFLICT' USING ERRCODE='PT409'; END IF;
   RETURN jsonb_build_object('id',l.id,'attested',l.attested_at IS NOT NULL);
  END IF;
 ELSE
  IF p_id IS NULL OR p_input IS NOT NULL THEN RAISE EXCEPTION 'FINANCE_PURCHASE_INVALID' USING ERRCODE='22023'; END IF;
  SELECT * INTO l FROM p6one_finance_closure.purchase_lines WHERE organization_id=p_tenant AND closing_month=p_month AND id=p_id;
  IF NOT FOUND OR l.author_id=v_actor OR NOT p6one_finance_closure.purchase_line_visible(l,'APPROVE')
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_DENIED' USING ERRCODE='42501'; END IF;
  IF l.attested_at IS NOT NULL THEN RETURN jsonb_build_object('id',l.id,'attested',true); END IF;
  UPDATE p6one_finance_closure.purchase_lines SET attested_by=v_actor,attested_at=clock_timestamp()
   WHERE organization_id=p_tenant AND id=l.id RETURNING * INTO l;
 END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,p_tenant,'finance.closure.purchase.'||p_action,'finance_closure_purchase',l.id,'success',
  jsonb_build_object('month',p_month,'kind',l.kind,'projectId',l.project_id,'supplierId',l.supplier_id,
   'reference',l.source_reference,'lineNumber',l.source_line,'evidenceVersionId',l.manifest_version_id));
 RETURN jsonb_build_object('id',l.id,'attested',l.attested_at IS NOT NULL);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid) TO authenticated;
-- Keep one journal operation, revision and audit stream across revenue and supplier adjustments.
DO $journal$
DECLARE v_original text; v_updated text; change record;
BEGIN
 SELECT pg_get_functiondef('public.p6one_finance_closure_journal(uuid,date,text,uuid,integer,text,text,bigint,text,uuid,text,uuid,integer,text)'::regprocedure)
 INTO v_original;
 v_updated:=v_original;
 FOR change IN SELECT * FROM (VALUES
  ($old$AND public.p6one_authorize(p_tenant,'commerce','READ','contract',e.source_order_id) IS TRUE
      ORDER BY$old$,$new$AND p6one_finance_closure.purchase_journal_source(p_tenant,e.source_order_id,e.source_purchase_id,'READ') IS TRUE
      ORDER BY$new$),
  ($old$AND public.p6one_authorize(p_tenant,'commerce','READ','contract',e.source_order_id) IS TRUE
        AND (p_action$old$,$new$AND p6one_finance_closure.purchase_journal_source(p_tenant,e.source_order_id,e.source_purchase_id,'VALIDATE') IS TRUE
        AND (p_action$new$),
  ($old$    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      NULL,NULL,NULL,NULL);$old$,$new$    IF p_kind IN ('FNP','CCA') THEN
      IF NOT p6one_finance_closure.purchase_ingestion_enabled() THEN
        RAISE EXCEPTION 'FINANCE_PURCHASE_SOURCE_UNAVAILABLE' USING ERRCODE='42501';
      END IF;
      v_evidence := p6one_finance_closure.validate_purchase_evidence(p_tenant,p_month,p_kind,
        p_source_key,p_source_line_number,NULL,NULL,NULL);
      RETURN jsonb_build_object('organizationId',p_tenant,'month',p_month,'reference',p_source_key,
        'lineNumber',p_source_line_number,'kind',p_kind,'periodStart',v_evidence->'periodStart','periodEnd',v_evidence->'periodEnd',
        'currency',v_evidence->'currency','maximumMinorUnits',v_evidence->'maximumMinorUnits',
        'evidenceVersionId',v_evidence->'documentVersionId');
    END IF;
    IF p_kind IS NOT NULL AND p_kind<>'FAE' THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE' USING ERRCODE='22023'; END IF;
    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      NULL,NULL,NULL,NULL);$new$),
  ($old$    IF p_kind<>'FAE' THEN RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE' USING ERRCODE='22023'; END IF;
    IF p_signed_minor_units<=0 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_BL_LINE_INVALID' USING ERRCODE='22023'; END IF;
    v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
      p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);
    INSERT INTO p6one_finance_closure.journal_entries (
      organization_id,month,posted_on,kind,currency,signed_minor_units,source_key,project_id,source_order_id,source_evidence
    ) VALUES (p_tenant,p_month,v_next-1,p_kind,p_currency,p_signed_minor_units,p_source_key||'#'||p_source_line_number::text,
      (v_evidence->>'projectId')::uuid,(v_evidence->>'orderId')::uuid,v_evidence)$old$,$new$    IF p_kind IN ('FNP','CCA') AND p6one_finance_closure.purchase_ingestion_enabled() THEN
      v_evidence := p6one_finance_closure.validate_purchase_evidence(p_tenant,p_month,p_kind,
        p_source_key,p_source_line_number,p_evidence_version_id,p_currency,p_signed_minor_units);
    ELSIF p_kind='FAE' THEN
      IF p_signed_minor_units<=0 THEN RAISE EXCEPTION 'FINANCE_CLOSURE_BL_LINE_INVALID' USING ERRCODE='22023'; END IF;
      v_evidence := p6one_finance_closure.validate_fae_evidence(p_tenant,p_month,p_source_key,p_source_line_number,
        p_evidence_version_id,p_currency,p_signed_minor_units,p_justification);
    ELSE
      RAISE EXCEPTION 'FINANCE_CLOSURE_SOURCE_NOT_AVAILABLE' USING ERRCODE='22023';
    END IF;
    INSERT INTO p6one_finance_closure.journal_entries (
      organization_id,month,posted_on,kind,currency,signed_minor_units,source_key,project_id,source_order_id,source_purchase_id,source_evidence
    ) VALUES (p_tenant,p_month,v_next-1,p_kind,p_currency,p_signed_minor_units,p_source_key||'#'||p_source_line_number::text,
      (v_evidence->>'projectId')::uuid,(v_evidence->>'orderId')::uuid,(v_evidence->>'purchaseLineId')::uuid,v_evidence)$new$),
  ($old$OR public.p6one_authorize(p_tenant,'commerce','READ','contract',v_original.source_order_id) IS NOT TRUE$old$,$new$OR p6one_finance_closure.purchase_journal_source(p_tenant,v_original.source_order_id,v_original.source_purchase_id,'VALIDATE') IS NOT TRUE$new$),
  ($old$currency,signed_minor_units,source_key,project_id,source_order_id,
      source_evidence,reverses_entry_id$old$,$new$currency,signed_minor_units,source_key,project_id,source_order_id,source_purchase_id,
      source_evidence,reverses_entry_id$new$),
  ($old$-v_original.signed_minor_units,v_original.source_key,v_original.project_id,v_original.source_order_id,
      v_original.source_evidence$old$,$new$-v_original.signed_minor_units,v_original.source_key,v_original.project_id,v_original.source_order_id,v_original.source_purchase_id,
      v_original.source_evidence$new$)
 ) patch(before_text,after_text) LOOP
  IF (length(v_updated)-length(replace(v_updated,change.before_text,'')))/length(change.before_text)<>1
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_JOURNAL_BODY_CHANGED'; END IF;
  v_updated:=replace(v_updated,change.before_text,change.after_text);
 END LOOP;
 EXECUTE v_updated;
END
$journal$;
COMMIT;
