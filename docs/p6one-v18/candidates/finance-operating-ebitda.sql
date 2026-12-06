-- Management EBITDA statements, linked to one approved GED version and the same Finance cut-off journal.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $check$
BEGIN
 IF to_regprocedure('p6one_finance_closure.checklist_evidence_visible(uuid,uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_finance_closure.purchase_journal_source(uuid,uuid,uuid,text)') IS NULL
 OR to_regprocedure('public.p6_money_reporting_context(uuid,text,text,uuid,date)') IS NULL
 OR to_regclass('p6one_finance_closure.journal_periods') IS NULL
 THEN RAISE EXCEPTION 'FINANCE_EBITDA_PREREQUISITES'; END IF;
END
$check$;

CREATE TABLE p6one_finance_closure.operating_statements (
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 month date NOT NULL CHECK (extract(day FROM month)=1),
 revision integer NOT NULL CHECK (revision>0),
 currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
 document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id),
 version_id uuid NOT NULL REFERENCES public.document_versions(id),
 snapshot jsonb NOT NULL,
 journal_revision integer NOT NULL,
 journal_amounts jsonb NOT NULL,
 ebitda_minor bigint NOT NULL CHECK (ebitda_minor BETWEEN -9007199254740991 AND 9007199254740991),
 prepared_by uuid NOT NULL,
 prepared_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 attested_by uuid,
 attested_at timestamptz,
 CHECK ((attested_by IS NULL)=(attested_at IS NULL) AND attested_by IS DISTINCT FROM prepared_by),
 PRIMARY KEY (organization_id,month,revision)
);
ALTER TABLE p6one_finance_closure.operating_statements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_finance_closure.operating_statements FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.operating_statement_document(
 p_tenant uuid,p_month date,p_currency text,p_document uuid,p_version uuid
) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT EXISTS(SELECT FROM public.platform_document_catalog d
  JOIN public.document_versions v ON (d.organization_id,d.id)=(v.organization_id,v.document_id)
  WHERE d.organization_id=p_tenant AND d.id=p_document AND v.id=p_version
   AND d.module_key='finance' AND d.category='operating_statement' AND d.status='approved' AND d.archived_at IS NULL
   AND v.metadata#>>'{operatingStatement,month}'=to_char(p_month,'YYYY-MM-DD')
   AND v.metadata#>>'{operatingStatement,currency}'=p_currency)
 AND p6one_finance_closure.checklist_evidence_visible(p_tenant,p_document,p_version)
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_statement_document(uuid,date,text,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.operating_journal(p_tenant uuid,p_month date,p_currency text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT CASE WHEN EXISTS (
  SELECT FROM public.project_financial_periods f WHERE f.organization_id=p_tenant AND f.archived_at IS NULL
   AND f.period_start<p_month+interval '1 month' AND f.period_end>=p_month
   AND (public.p6one_authorize(p_tenant,'finance','READ','project',f.project_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,'projects','READ','project',f.project_id) IS NOT TRUE)
 ) OR (count(e.id)>0 AND coalesce(bool_or(j.locked),false) IS NOT TRUE)
 OR coalesce(bool_or(e.currency IS DISTINCT FROM p_currency
     OR public.p6one_authorize(p_tenant,'finance','READ','project',e.project_id) IS NOT TRUE
     OR public.p6one_authorize(p_tenant,'projects','READ','project',e.project_id) IS NOT TRUE
     OR p6one_finance_closure.purchase_journal_source(p_tenant,e.source_order_id,e.source_purchase_id,'READ') IS NOT TRUE)
     FILTER (WHERE e.id IS NOT NULL),false)
 THEN NULL ELSE jsonb_build_object(
   'revision',coalesce(max(j.revision),0),
   'amounts',jsonb_build_object(
    'FAE',coalesce(sum(e.signed_minor_units) FILTER (WHERE e.kind='FAE'),0),
    'PCA',coalesce(sum(e.signed_minor_units) FILTER (WHERE e.kind='PCA'),0),
    'FNP',coalesce(sum(e.signed_minor_units) FILTER (WHERE e.kind='FNP'),0),
    'CCA',coalesce(sum(e.signed_minor_units) FILTER (WHERE e.kind='CCA'),0)))
 END
 FROM (SELECT p_tenant AS organization_id,p_month AS "month") s
 LEFT JOIN p6one_finance_closure.journal_periods j USING (organization_id,month)
 LEFT JOIN p6one_finance_closure.journal_entries e USING (organization_id,month)
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_journal(uuid,date,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.operating_candidate_amount(p_snapshot jsonb,p_journal jsonb)
RETURNS bigint LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $body$
DECLARE x jsonb; k text; v numeric; result numeric:=0;
 categories text[]:=ARRAY['operatingRevenue','directOperatingCharges','overheads','depreciation','amortization','impairments'];
 seen text[]:='{}'; refs text[]:='{}';
BEGIN
 IF jsonb_typeof(p_snapshot) IS DISTINCT FROM 'object' OR octet_length(p_snapshot::text)>8192
 OR (SELECT count(*) FROM jsonb_object_keys(p_snapshot))<>7
 OR NOT (p_snapshot ?& ARRAY['version','currency','documentId','versionId','basis','lines','adjustments'])
 OR p_snapshot->'version' IS DISTINCT FROM '1'::jsonb
 OR p_snapshot->>'basis' IS DISTINCT FROM 'operating_before_journal_and_exclusions'
 OR jsonb_typeof(p_snapshot->'lines') IS DISTINCT FROM 'array'
 OR jsonb_typeof(p_snapshot->'adjustments') IS DISTINCT FROM 'object'
 THEN RAISE EXCEPTION 'FINANCE_EBITDA_INCOMPLETE' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_snapshot->'lines')<>6 OR p_journal IS NULL
 OR p_snapshot->'adjustments' IS DISTINCT FROM p_journal->'amounts'
 THEN RAISE EXCEPTION 'FINANCE_EBITDA_UNRECONCILED' USING ERRCODE='PT409'; END IF;
 FOR x IN SELECT * FROM jsonb_array_elements(p_snapshot->'lines') LOOP
  IF jsonb_typeof(x) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(x))<>3
  OR NOT (x ?& ARRAY['category','sourceLine','amountMinor'])
  OR x->>'category' IS NULL OR NOT (x->>'category'=ANY(categories)) OR x->>'category'=ANY(seen)
  OR x->>'sourceLine' IS NULL OR length(x->>'sourceLine') NOT BETWEEN 1 AND 120
  OR btrim(x->>'sourceLine') IS DISTINCT FROM x->>'sourceLine' OR x->>'sourceLine' ~ '[[:cntrl:]]'
  OR lower(x->>'sourceLine')=ANY(refs) OR jsonb_typeof(x->'amountMinor') IS DISTINCT FROM 'number'
  OR x->>'amountMinor' !~ '^(0|[1-9][0-9]{0,15})$'
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_INCOMPLETE' USING ERRCODE='22023'; END IF;
  k:=x->>'category'; v:=(x->>'amountMinor')::numeric;
  IF v>9007199254740991 THEN RAISE EXCEPTION 'FINANCE_EBITDA_INCOMPLETE' USING ERRCODE='22023'; END IF;
  seen:=array_append(seen,k); refs:=array_append(refs,lower(x->>'sourceLine'));
  result:=result+CASE WHEN k='operatingRevenue' THEN v
    WHEN k IN ('directOperatingCharges','overheads') THEN -v ELSE 0 END;
 END LOOP;
 result:=result+(p_journal#>>'{amounts,FAE}')::numeric+(p_journal#>>'{amounts,PCA}')::numeric
  -(p_journal#>>'{amounts,FNP}')::numeric-(p_journal#>>'{amounts,CCA}')::numeric;
 IF abs(result)>9007199254740991 THEN RAISE EXCEPTION 'FINANCE_EBITDA_INCOMPLETE' USING ERRCODE='22023'; END IF;
 RETURN result::bigint;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_candidate_amount(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.operating_statement_visible(p_row p6one_finance_closure.operating_statements)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $body$
DECLARE v_journal jsonb;
BEGIN
 IF public.p6_money_reporting_context(p_row.organization_id,'finance','tenant',NULL,
    (p_row.month+interval '1 month')::date-1)->>'reporting_currency' IS DISTINCT FROM p_row.currency
 OR NOT p6one_finance_closure.operating_statement_document(p_row.organization_id,p_row.month,p_row.currency,p_row.document_id,p_row.version_id)
 THEN RETURN false; END IF;
 v_journal:=p6one_finance_closure.operating_journal(p_row.organization_id,p_row.month,p_row.currency);
 RETURN v_journal IS NOT NULL AND (v_journal->>'revision')::integer=p_row.journal_revision
   AND (v_journal->'amounts')=p_row.journal_amounts;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_statement_visible(p6one_finance_closure.operating_statements)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.operating_statement_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_statement_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.p6one_finance_operating_statement(
 p_tenant uuid,p_month date,p_action text,p_revision integer DEFAULT NULL,p_snapshot jsonb DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_actor uuid:=auth.uid(); v_latest p6one_finance_closure.operating_statements%ROWTYPE;
 v_document uuid; v_version uuid; v_currency text; v_journal jsonb; v_amount bigint; v_monthly jsonb; v_ytd jsonb; v_draft jsonb;
 v_can_prepare boolean; v_can_attest boolean; v_periods integer; v_end date:=(p_month+interval '1 month')::date-1;
BEGIN
 IF v_actor IS NULL OR p_tenant IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR
  public.is_organization_member(p_tenant) IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE OR
  p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE
 THEN RAISE EXCEPTION 'FINANCE_EBITDA_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM p6one_session_read.require_active(true);
 IF p_month IS NULL OR p_month<DATE '1900-01-01' OR p_month>=DATE '2199-12-01'
 OR extract(day FROM p_month)<>1 OR v_end>=current_date
 OR p_action IS NULL OR p_action NOT IN ('get','prepare','attest')
 OR (p_action='get' AND (p_revision IS NOT NULL OR p_snapshot IS NOT NULL))
 OR (p_action<>'get' AND (p_revision IS NULL OR p_revision<0))
 OR (p_action='attest' AND p_snapshot IS NOT NULL)
 THEN RAISE EXCEPTION 'FINANCE_EBITDA_INVALID' USING ERRCODE='22023'; END IF;

 IF p_action<>'get' THEN
  IF NOT p6one_finance_closure.operating_statement_enabled() THEN RAISE EXCEPTION 'FINANCE_EBITDA_DENIED' USING ERRCODE='42501'; END IF;
  PERFORM p6one_finance_closure.reserve_journal_tenant(p_tenant);
  PERFORM p6one_session_read.require_active(true);
  IF public.is_organization_member(p_tenant) IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance','READ') IS NOT TRUE
  OR p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view') IS NOT TRUE
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 v_currency:=public.p6_money_reporting_context(p_tenant,'finance','tenant',NULL,v_end)->>'reporting_currency';
 v_can_prepare:=p6one_finance_closure.operating_statement_enabled()
  AND public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE
  AND p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE;
 v_can_attest:=p6one_finance_closure.operating_statement_enabled()
  AND public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE
  AND p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit') IS TRUE;
 SELECT * INTO v_latest FROM p6one_finance_closure.operating_statements
 WHERE organization_id=p_tenant AND month=p_month ORDER BY revision DESC LIMIT 1;
 IF p_action='prepare' THEN
  IF NOT v_can_prepare THEN RAISE EXCEPTION 'FINANCE_EBITDA_DENIED' USING ERRCODE='42501'; END IF;
  IF v_currency IS NULL OR v_currency IS DISTINCT FROM p_snapshot->>'currency'
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_CURRENCY_UNAVAILABLE' USING ERRCODE='22023'; END IF;
  IF NOT pg_input_is_valid(coalesce(p_snapshot->>'documentId',''),'uuid')
     OR NOT pg_input_is_valid(coalesce(p_snapshot->>'versionId',''),'uuid')
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_PROOF_UNAVAILABLE' USING ERRCODE='22023'; END IF;
  v_document:=(p_snapshot->>'documentId')::uuid; v_version:=(p_snapshot->>'versionId')::uuid;
  IF NOT p6one_finance_closure.operating_statement_document(p_tenant,p_month,v_currency,v_document,v_version)
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_PROOF_UNAVAILABLE' USING ERRCODE='42501'; END IF;
  v_journal:=p6one_finance_closure.operating_journal(p_tenant,p_month,v_currency);
  v_amount:=p6one_finance_closure.operating_candidate_amount(p_snapshot,v_journal);
  IF v_latest.prepared_by=v_actor AND v_latest.snapshot=p_snapshot
     AND v_latest.journal_revision=(v_journal->>'revision')::integer
  THEN RETURN jsonb_build_object('revision',v_latest.revision,'attested',v_latest.attested_at IS NOT NULL); END IF;
  IF p_revision IS DISTINCT FROM coalesce(v_latest.revision,0) THEN RAISE EXCEPTION 'FINANCE_EBITDA_STALE' USING ERRCODE='PT409'; END IF;
  INSERT INTO p6one_finance_closure.operating_statements(organization_id,month,revision,currency,document_id,version_id,
   snapshot,journal_revision,journal_amounts,ebitda_minor,prepared_by)
  VALUES(p_tenant,p_month,p_revision+1,v_currency,v_document,v_version,p_snapshot,(v_journal->>'revision')::integer,
   v_journal->'amounts',v_amount,v_actor) RETURNING * INTO v_latest;
 ELSIF p_action='attest' THEN
  IF NOT v_can_attest OR v_latest.prepared_by=v_actor
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_DENIED' USING ERRCODE='42501'; END IF;
  IF v_latest.revision IS DISTINCT FROM p_revision OR NOT p6one_finance_closure.operating_statement_visible(v_latest)
  THEN RAISE EXCEPTION 'FINANCE_EBITDA_STALE' USING ERRCODE='PT409'; END IF;
  IF v_latest.attested_at IS NOT NULL THEN RETURN jsonb_build_object('revision',v_latest.revision,'attested',true); END IF;
  UPDATE p6one_finance_closure.operating_statements SET attested_by=v_actor,attested_at=clock_timestamp()
  WHERE (organization_id,month,revision)=(p_tenant,p_month,p_revision) RETURNING * INTO v_latest;
 END IF;
 IF p_action<>'get' THEN
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(v_actor,p_tenant,'finance.ebitda.'||p_action,'finance_operating_statement',v_latest.version_id,'success',
   jsonb_build_object('month',p_month,'revision',v_latest.revision,'documentId',v_latest.document_id,
    'currency',v_latest.currency,'journalRevision',v_latest.journal_revision));
  RETURN jsonb_build_object('revision',v_latest.revision,'attested',v_latest.attested_at IS NOT NULL);
 END IF;

 IF (v_can_prepare OR v_can_attest) AND v_latest.revision IS NOT NULL AND v_latest.attested_at IS NULL
  AND p6one_finance_closure.operating_statement_visible(v_latest)
 THEN v_draft:=jsonb_build_object('revision',v_latest.revision,'snapshot',v_latest.snapshot,
    'canAttest',v_can_attest AND v_latest.prepared_by<>v_actor); END IF;
 v_periods:=extract(month FROM p_month);
 WITH latest AS (
  SELECT DISTINCT ON (month) * FROM p6one_finance_closure.operating_statements
  WHERE organization_id=p_tenant AND month BETWEEN date_trunc('year',p_month)::date AND p_month AND attested_at IS NOT NULL
  ORDER BY month,revision DESC
 ), visible AS MATERIALIZED (
  SELECT l.* FROM latest l WHERE p6one_finance_closure.operating_statement_visible(l)
 )
 SELECT (SELECT jsonb_build_object('revision',v.revision,'minorUnits',v.ebitda_minor,'currency',v.currency,
    'documentId',v.document_id,'versionId',v.version_id) FROM visible v WHERE month=p_month),
  jsonb_build_object('expected',v_periods,'covered',count(*),'minorUnits',
    CASE WHEN count(*)=v_periods AND count(DISTINCT currency)=1 AND abs(sum(ebitda_minor))<=9007199254740991
      THEN sum(ebitda_minor)::bigint END,
    'currency',CASE WHEN count(DISTINCT currency)=1 THEN min(currency) END)
 INTO v_monthly,v_ytd FROM visible;
 RETURN jsonb_build_object('month',p_month,'monthly',v_monthly,'ytd',v_ytd,
  'currentRevision',CASE WHEN v_can_prepare OR v_can_attest THEN coalesce(v_latest.revision,0) ELSE 0 END,
  'canPrepare',v_can_prepare AND v_currency IS NOT NULL,'reportingCurrency',v_currency,'draft',v_draft);
END
$body$;
REVOKE ALL ON FUNCTION public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb) TO authenticated;
COMMIT;
