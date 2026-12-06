\set ON_ERROR_STOP on
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_billing_drafts;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_finance_closure;
GRANT USAGE ON SCHEMA public,p6one_billing_drafts TO authenticated;
CREATE TABLE p6one_delivery.counters(organization_id uuid,entity_type text,year integer,counter integer,prefix text,padding int,
 PRIMARY KEY(organization_id,entity_type,year),CONSTRAINT counters_entity_type_check CHECK(entity_type IN ('bl','bdf')));
CREATE TABLE p6one_delivery.number_policies(organization_id uuid,entity_type text,prefix text,reset_policy text);
CREATE TABLE public.project_financial_periods(organization_id uuid,invoice_reference text);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
CREATE TABLE p6one_billing_drafts.issued_references(organization_id uuid,reference text,document_type text,draft_id uuid,
 PRIMARY KEY(organization_id,reference));
CREATE TABLE p6one_billing_drafts.issued_snapshots(organization_id uuid,reference text,snapshot jsonb,
 PRIMARY KEY(organization_id,reference));
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT '30000000-0000-4000-8000-000000000001'::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$SELECT auth.uid()$$;
CREATE FUNCTION public.is_organization_member(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='20000000-0000-4000-8000-000000000001'::uuid
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member($1) AND $2='finance'
  AND ($3='READ' OR current_setting('fixture.approver',true)='yes')
$$;
CREATE FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $2='view' OR ($2='issue' AND current_setting('fixture.approver',true)='yes')
$$;
CREATE FUNCTION p6one_billing_drafts.is_founder_tenant_mode(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_billing_drafts.finance_billing_objects_allowed(uuid,text,uuid,uuid[],uuid[])
 RETURNS boolean LANGUAGE sql STABLE AS $$SELECT current_setting('fixture.scope',true)='yes'$$;
CREATE FUNCTION p6one_billing_drafts.billing_reference_ceiling() RETURNS integer LANGUAGE sql IMMUTABLE AS $$SELECT 2147483647$$;
CREATE FUNCTION p6one_finance_closure.reserve_journal_tenant(uuid) RETURNS void LANGUAGE sql AS $$SELECT$$;
CREATE FUNCTION p6one_finance_closure.assert_project_period_open(uuid,date,date) RETURNS void LANGUAGE plpgsql AS $$BEGIN
 IF current_setting('fixture.locked',true)='yes' THEN RAISE EXCEPTION 'LOCKED' USING ERRCODE='PT409'; END IF; END$$;
-- Hosted canonical definition, identical signature and source text.
CREATE OR REPLACE FUNCTION p6one_delivery.next_number(p_tenant uuid, p_entity text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  reference_year integer := extract(year FROM current_date);
  issued bigint;
  issued_prefix text;
  prefix text;
  legacy_prefixes text[];
  legacy_kinds text[];
  source_relation regclass;
  source_column text := 'code';
  document_type text;
  assigned bigint := 0;
  reference_limit integer := 999;
  consumed bigint := 0;
  configured_policy p6one_delivery.number_policies%ROWTYPE;
BEGIN
  -- Shares the existing configuration lock. Under a concurrent first issuance,
  -- the counter's primary key and bounded upsert remain authoritative.
  PERFORM pg_advisory_xact_lock(hashtextextended('quality-number:'||p_tenant::text||':'||p_entity,0));

  CASE p_entity
    WHEN 'opportunity' THEN
      prefix := 'OPP'; source_relation := 'public.commercial_opportunities'; legacy_kinds := ARRAY['opp'];
    WHEN 'project' THEN prefix := 'PRJ'; source_relation := 'public.project_projects';
    WHEN 'quote', 'order', 'contract' THEN
      prefix := upper(p_entity); source_relation := 'public.commercial_documents';
      source_column := 'reference'; document_type := p_entity;
    WHEN 'bl', 'bdf' THEN
      prefix := CASE p_entity WHEN 'bl' THEN 'BL' ELSE 'BFA' END;
      reference_limit := p6one_billing_drafts.billing_reference_ceiling();
      source_relation := 'p6one_billing_drafts.issued_references';
      source_column := 'reference';
      document_type := p_entity;
    WHEN 'document' THEN prefix := 'DOCUMENT'; source_relation := 'public.platform_document_catalog';
    WHEN 'audit' THEN
      prefix := 'AUDIT'; source_relation := 'public.project_audits'; source_column := 'audit_number';
      legacy_prefixes := ARRAY['AUD','AUDIT']; legacy_kinds := ARRAY['aud','audit'];
    WHEN 'risk' THEN
      prefix := 'RISK'; source_relation := 'public.project_risks';
      legacy_prefixes := ARRAY['RIS','RISK']; legacy_kinds := ARRAY['ris','risk'];
    WHEN 'ncr' THEN
      prefix := 'NCR'; source_relation := 'public.project_nonconformities';
      legacy_prefixes := ARRAY['NC','NCR']; legacy_kinds := ARRAY['nc','ncr'];
    WHEN 'deliverable' THEN
      prefix := 'DELIVERABLE'; source_relation := 'public.project_deliverables';
      legacy_prefixes := ARRAY['DEL','LIV','DELIVERABLE']; legacy_kinds := ARRAY['del','liv','deliverable'];
    WHEN 'req' THEN prefix := 'REQ'; source_relation := 'p6one_delivery.business_requirements';
    WHEN 'capa' THEN prefix := 'CAPA';
    ELSE RAISE EXCEPTION 'NUMBERING_UNKNOWN_TYPE' USING ERRCODE = '22023';
  END CASE;

  SELECT * INTO configured_policy FROM p6one_delivery.number_policies
  WHERE organization_id=p_tenant AND entity_type=p_entity;
  IF configured_policy.reset_policy='NEVER' OR EXISTS (
    SELECT 1 FROM p6one_delivery.counters
    WHERE organization_id=p_tenant AND entity_type=p_entity AND year=0
  ) THEN
    RAISE EXCEPTION 'NUMBERING_LEGACY_RESET_POLICY' USING ERRCODE='22023';
  END IF;
  prefix := coalesce(configured_policy.prefix,prefix);

  -- Preserve the original prefix of an already started scope. A changed width
  -- applies only to newly issued text, independent of the counter metadata.
  SELECT c.prefix INTO issued_prefix FROM p6one_delivery.counters AS c
  WHERE c.organization_id=p_tenant AND c.entity_type=p_entity AND c.year=reference_year;
  IF FOUND THEN prefix := issued_prefix; END IF;

  IF legacy_kinds IS NOT NULL THEN
    SELECT coalesce(max(last_value),0) INTO consumed FROM public.project_number_sequences
    WHERE organization_id=p_tenant AND sequence_kind=ANY(legacy_kinds) AND sequence_year=reference_year;
  END IF;

  IF source_relation IS NOT NULL THEN
    -- Match exact historical references in the same tenant. Include archived
    -- rows. Strip leading zeroes without casting unbounded historical strings.
    EXECUTE format($query$
      SELECT coalesce(max(CASE WHEN $4 AND length(suffix)<=10 THEN coalesce(nullif(suffix,''),'0')::bigint
                               WHEN $4 THEN 2147483648
                               WHEN length(suffix)>3 THEN 1000
                               ELSE coalesce(nullif(suffix,''),'0')::integer END),0)
      FROM (
        SELECT ltrim(substr(src.%1$I,length(key.head)+1),'0') AS suffix
        FROM %2$s AS src
        CROSS JOIN unnest($2::text[]) AS key(head)
        WHERE src.organization_id=$1 AND starts_with(src.%1$I,key.head)
          AND substr(src.%1$I,length(key.head)+1) ~ '^[0-9]+$'
          %3$s
      ) AS matches
    $query$,source_column,source_relation,
      CASE WHEN document_type IS NULL THEN '' ELSE 'AND src.document_type=$3' END)
    INTO assigned USING p_tenant,
      ARRAY(SELECT candidate||'-'||reference_year||'-'
            FROM unnest(array_append(legacy_prefixes,prefix)) AS candidate),document_type,p_entity IN ('bl','bdf');
  END IF;

  consumed := greatest(consumed,assigned);
  IF consumed >= reference_limit THEN
    RAISE EXCEPTION 'NUMBERING_LIMIT_REACHED' USING ERRCODE='22023';
  END IF;

  INSERT INTO p6one_delivery.counters AS counter_state(organization_id,entity_type,year,counter,prefix,padding)
  VALUES(p_tenant,p_entity,reference_year,consumed+1,prefix,3)
  ON CONFLICT(organization_id,entity_type,year) DO UPDATE
  SET counter=greatest(counter_state.counter,consumed)+1
  WHERE greatest(counter_state.counter,consumed)<reference_limit
  RETURNING counter_state.counter,counter_state.prefix INTO issued,prefix;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NUMBERING_LIMIT_REACHED' USING ERRCODE='22023';
  END IF;

  RETURN prefix||'-'||reference_year||'-'||lpad(issued::text,greatest(3,length(issued::text)),'0');
END
$function$;
CREATE FUNCTION pg_temp.ok(value boolean,label text) RETURNS void LANGUAGE plpgsql AS $$BEGIN
 IF value IS NOT TRUE THEN RAISE EXCEPTION 'Failed: %',label; END IF; END$$;
CREATE FUNCTION pg_temp.denied(command text,state text) RETURNS boolean LANGUAGE plpgsql AS $$BEGIN
 EXECUTE command; RETURN false; EXCEPTION WHEN OTHERS THEN IF SQLSTATE=state THEN RETURN true; END IF; RAISE; END$$;
\set org '20000000-0000-4000-8000-000000000001'
\set other '20000000-0000-4000-8000-000000000003'
\set command_deposit '30000000-0000-4000-8000-000000000011'
\set command_credit '30000000-0000-4000-8000-000000000012'
\set command_final '30000000-0000-4000-8000-000000000013'
INSERT INTO public.project_financial_periods SELECT :'org','FAC-'||extract(year FROM current_date)||'-999';
INSERT INTO p6one_billing_drafts.issued_references VALUES
 (:'org','BFA-2026-001','bdf','40000000-0000-4000-8000-000000000001');
INSERT INTO p6one_billing_drafts.issued_snapshots VALUES (:'org','BFA-2026-001',
'{"currency":"EUR","customerName":"Atelier synthétique","clientId":"50000000-0000-4000-8000-000000000001",
"lines":[{"lineNumber":1,"description":"Livraison","projectId":"60000000-0000-4000-8000-000000000001",
"orderId":"70000000-0000-4000-8000-000000000001","orderLineId":"80000000-0000-4000-8000-000000000001","totalCents":12000}],
"blAllocations":[{"blReference":"BL-2026-001","blLineNumber":1}]}');
\ir finance-billing-invoice-issue.sql
SELECT pg_temp.ok(pg_temp.denied(format('INSERT INTO public.project_financial_periods VALUES (%L,%L)',
 :'org','FAC-2026-002'),'PT409'),'manual historical period cannot claim new series');
SET ROLE authenticated;
SET fixture.aal='aal2';
SET fixture.scope='yes';
SET fixture.approver='yes';
SELECT pg_temp.ok((r->>'netCents')::integer=3600 AND (r->>'taxCents')::integer=720
 AND (r->>'totalCents')::integer=4320 AND r->>'reference' IS NULL,'deposit preview exact')
 FROM public.p6one_billing_invoice(:'org','BFA-2026-001','preview','deposit',NULL,'[2000]',3000,NULL,current_date+30,'TVA attestée') r;
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*)=0 FROM p6one_delivery.counters),'preview does not allocate official numbers');
SET ROLE authenticated;
SET fixture.locked='yes';
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L,%L,%L,%L,3000,NULL,current_date+30,%L,%L)',
 :'org','BFA-2026-001','issue','deposit',:'command_deposit','[2000]','TVA attestée','[3600,720,4320]'),'PT409'),'closed period refused');
SET fixture.locked='no';
SELECT r->>'reference' AS deposit_ref,r->>'id' AS deposit_id FROM public.p6one_billing_invoice(:'org','BFA-2026-001',
 'issue','deposit',:'command_deposit','[2000]',3000,NULL,current_date+30,'TVA attestée','[3600,720,4320]') r \gset
SELECT pg_temp.ok(:'deposit_ref' LIKE 'FAC-%-1000','historical 999 respected');
SELECT pg_temp.ok(r->>'id'=:'deposit_id','same command safely replayed')
 FROM public.p6one_billing_invoice(:'org','BFA-2026-001','issue','deposit',:'command_deposit','[2000]',3000,NULL,current_date+30,
  'TVA attestée','[3600,720,4320]') r;
SELECT pg_temp.ok((r->>'netCents')::integer=8400 AND (r->>'taxCents')::integer=1680 AND r->>'depositReference'=:'deposit_ref',
 'invoice deducts projected deposit net and tax')
 FROM public.p6one_billing_invoice(:'org','BFA-2026-001','preview','invoice',NULL,'[2000]',NULL,NULL,current_date+30,'TVA attestée') r;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L,%L,%L,%L,NULL,NULL,current_date+30,%L,%L)',
 :'org','BFA-2026-001','issue','invoice',:'command_final','[2000]','TVA attestée','[12000,2400,14400]'),'PT409'),'stale preview refused');
SELECT r->>'reference' AS invoice_ref FROM public.p6one_billing_invoice(:'org','BFA-2026-001','issue','invoice',:'command_final',
 '[2000]',NULL,NULL,current_date+30,'TVA attestée','[8400,1680,10080]') r \gset
SELECT pg_temp.ok((r->>'totalCents')::integer=-10080 AND r->>'correctsReference'=:'invoice_ref',
 'credit exactly reverses the chosen issued invoice')
 FROM public.p6one_billing_invoice(:'org','BFA-2026-001','issue','credit',:'command_credit',NULL,NULL,:'invoice_ref',NULL,
  'Avoir intégral attesté','[-8400,-1680,-10080]') r;
SELECT pg_temp.ok(jsonb_array_length(public.p6one_billing_invoice(:'org','BFA-2026-001','read')->'documents')=3,'persists exactly three linked documents');
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L,%L,gen_random_uuid(),%L,NULL,NULL,current_date+30,%L,%L)',
 :'org','BFA-2026-001','issue','invoice','[2000]','TVA attestée','[8400,1680,10080]'),'PT409'),'another command cannot issue the same invoice');
SET fixture.approver='no';
SELECT pg_temp.ok((public.p6one_billing_invoice(:'org','BFA-2026-001','read')->>'canIssue')='false','read-only actor has no issue controls');
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L,%L,gen_random_uuid(),%L,NULL,NULL,current_date+30,%L,%L)',
 :'org','BFA-2026-001','issue','invoice','[2000]','TVA attestée','[8400,1680,10080]'),'42501'),'READ does not authorize issuance');
SET fixture.approver='yes';
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L)',:'other','BFA-2026-001','read'),'42501'),'outside tenant');
SET fixture.aal='aal1';
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L)',:'org','BFA-2026-001','read'),'42501'),'MFA required');
SET fixture.aal='aal2';
SET fixture.scope='no';
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L)',:'org','BFA-2026-001','read'),'42501'),'canonical object refusal');
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*)=3 FROM public.canonical_audit_events),'only successful issuing is audited');
\ir finance-billing-invoice-issue-rollback.sql
SELECT pg_temp.ok((SELECT count(*)=3 FROM p6one_billing_drafts.issued_invoices) AND
 (SELECT count(*)=1 FROM public.project_financial_periods),'rollback preserves documents and legacy period');
SET ROLE authenticated;
SELECT pg_temp.ok(pg_temp.denied(format('SELECT public.p6one_billing_invoice(%L,%L,%L)',:'org','BFA-2026-001','read'),'42501'),'rollback closes client RPC');
\echo P6ONE_TEST_PASS invoice, deposit, credit, allocator, rollback and canonical scope
