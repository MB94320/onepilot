\set ON_ERROR_STOP on
\set billing_bl_evidence_keep on
\ir finance-billing-bl-evidence-intake.test.pg.sql

-- Use the exact DEMO allocator and trigger; migration checks their body hashes.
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
CREATE OR REPLACE FUNCTION p6one_delivery.require_canonical_business_reference()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE assigned text := to_jsonb(NEW)->>TG_ARGV[0];
BEGIN
  IF TG_OP='UPDATE' THEN
    IF assigned IS DISTINCT FROM (to_jsonb(OLD)->>TG_ARGV[0]) THEN
      RAISE EXCEPTION 'BUSINESS_REFERENCE_IMMUTABLE' USING ERRCODE='23514';
    END IF;
  ELSIF assigned IS NULL OR assigned !~ '^[A-Z][A-Z0-9]*-[1-9][0-9]{3}-[0-9]{3}$'
        OR right(assigned,3)='000' THEN
    RAISE EXCEPTION 'NUMBERING_BACKEND_NOT_READY' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER zz_p6_canonical_document_reference BEFORE INSERT OR UPDATE ON public.platform_document_catalog
 FOR EACH ROW EXECUTE FUNCTION p6one_delivery.require_canonical_business_reference('code');

-- The BL harness originally permits only the entities it exercises. Match
-- the hosted entity constraint when introducing the real document counter.
ALTER TABLE p6one_delivery.counters DROP CONSTRAINT counters_entity_type_check;
ALTER TABLE p6one_delivery.counters ADD CONSTRAINT counters_entity_type_check CHECK (
  entity_type=ANY(ARRAY['bl','bdf']) OR entity_type=ANY(ARRAY['opportunity','project','quote','order','contract',
    'document','deliverable','risk','audit','ncr','capa','req'])
);

INSERT INTO p6one_delivery.counters (organization_id,entity_type,year,counter,prefix,padding)
VALUES ('10000000-0000-0000-0000-000000000001','document',extract(year FROM current_date)::int,2,'DOCUMENT',3);

CREATE TEMP TABLE fixture_canonical_evidence(receipt jsonb, request_id uuid);
GRANT INSERT,SELECT ON fixture_canonical_evidence TO authenticated;
\set tenant '10000000-0000-0000-0000-000000000001'
\set request '00000000-0000-4000-8000-000000000001'
SELECT set_config('p6one.fixture_canonical_bl',(SELECT data->>'reference' FROM fixture_proof_operation),false);

SET p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET p6one.test_aal2='yes';
SET p6one.test_jwt_aal='aal2';
SET p6one.test_customer_read='yes';
SET p6one.test_finance_read='yes';
SET p6one.test_document_read='yes';
SET p6one.test_document_write='yes';
SET p6one.test_exact_scope='yes';
SET ROLE authenticated;
DO $negative$
BEGIN
 BEGIN
  PERFORM public.p6one_billing_document_prepare_bl_evidence_intake(
    '10000000-0000-0000-0000-000000000001',current_setting('p6one.fixture_canonical_bl'),'00000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'Old forged reference passed the real trigger';
 EXCEPTION WHEN check_violation THEN
  IF SQLERRM<>'NUMBERING_BACKEND_NOT_READY' THEN RAISE; END IF;
 END;
END
$negative$;
RESET ROLE;

\ir finance-billing-bl-evidence-canonical-number.sql
SET ROLE authenticated;
INSERT INTO fixture_canonical_evidence
 SELECT public.p6one_billing_document_prepare_bl_evidence_intake(:'tenant',current_setting('p6one.fixture_canonical_bl'),:'request'),:'request';
DO $replay$
BEGIN
 IF public.p6one_billing_document_prepare_bl_evidence_intake(
   '10000000-0000-0000-0000-000000000001',current_setting('p6one.fixture_canonical_bl'),
   '00000000-0000-4000-8000-000000000001') IS DISTINCT FROM (SELECT receipt FROM fixture_canonical_evidence)
 THEN RAISE EXCEPTION 'Canonical retry allocated a different GED reservation'; END IF;
END
$replay$;
RESET ROLE;
DO $check$
BEGIN
 IF NOT EXISTS (
   SELECT FROM public.platform_document_catalog d
   JOIN fixture_canonical_evidence f ON d.id=(f.receipt->>'documentId')::uuid
   JOIN public.document_versions v ON v.document_id=d.id AND v.id=(f.receipt->>'versionId')::uuid
   JOIN p6one_billing_drafts.issued_references bl ON bl.organization_id=d.organization_id AND bl.draft_id::text=d.source_reference
   WHERE d.code='DOCUMENT-'||extract(year FROM current_date)::int||'-003'
     AND d.status='draft' AND v.status='PENDING' AND bl.reference=current_setting('p6one.fixture_canonical_bl')
 ) OR (SELECT counter FROM p6one_delivery.counters WHERE organization_id='10000000-0000-0000-0000-000000000001'
       AND entity_type='document' AND year=extract(year FROM current_date)::int) IS DISTINCT FROM 3
 OR (SELECT count(*) FROM p6one_billing_drafts.bl_evidence_intakes WHERE client_request='00000000-0000-4000-8000-000000000001')<>1
 OR (SELECT count(*) FROM public.canonical_audit_events a JOIN fixture_canonical_evidence f ON a.target_id=(f.receipt->>'documentId')::uuid
       WHERE a.action_key='billing_bl.prepare_evidence_intake')<>1
 THEN RAISE EXCEPTION 'Canonical numbering, frozen BL binding, retry counter or audit does not match'; END IF;
END
$check$;

\ir finance-billing-bl-evidence-canonical-number-rollback.sql
DO $checkpoint$
BEGIN
 IF NOT EXISTS (
   SELECT FROM public.platform_document_catalog d JOIN fixture_canonical_evidence f ON d.id=(f.receipt->>'documentId')::uuid
   WHERE d.code='DOCUMENT-'||extract(year FROM current_date)::int||'-003'
 ) OR (SELECT counter FROM p6one_delivery.counters WHERE organization_id='10000000-0000-0000-0000-000000000001'
       AND entity_type='document' AND year=extract(year FROM current_date)::int) IS DISTINCT FROM 3
 THEN RAISE EXCEPTION 'Rollback altered a reserved document or number'; END IF;
END
$checkpoint$;
SELECT 'BL_EVIDENCE_CANONICAL_DOCUMENT_NUMBER_PASS';
