\set ON_ERROR_STOP on
-- Run only in an empty/disposable PostgreSQL instance after installing the
-- exact p6one_delivery.next_number body and the allocator's fixture dependencies.
DO $roles$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname=name) THEN EXECUTE format('CREATE ROLE %I',name); END IF;
  END LOOP;
END
$roles$;
REVOKE ALL ON FUNCTION p6one_delivery.next_number(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
CREATE SCHEMA p6one_billing_drafts;
CREATE TABLE public.finance_billing_document_drafts (
  organization_id uuid NOT NULL, id uuid NOT NULL, kind text NOT NULL, version integer NOT NULL,
  PRIMARY KEY (organization_id,id)
);
ALTER TABLE p6one_delivery.counters ADD CONSTRAINT counters_entity_type_check CHECK (entity_type IN ('order','req'));

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-numbering.sql

BEGIN;
DO $test$
DECLARE
  org uuid := 'b1111111-0000-0000-0000-000000000001';
  other uuid := 'b1111111-0000-0000-0000-000000000002';
  full_org uuid := 'b1111111-0000-0000-0000-000000000003';
  doc_a uuid := 'b1111111-0000-0000-0000-000000000011';
  doc_b uuid := 'b1111111-0000-0000-0000-000000000012';
  doc_c uuid := 'b1111111-0000-0000-0000-000000000013';
  y text := extract(year FROM current_date)::integer::text;
  number text;
BEGIN
  IF has_table_privilege('authenticated','p6one_billing_drafts.issued_references','SELECT,INSERT,UPDATE,DELETE')
     OR has_function_privilege('authenticated','p6one_delivery.next_number(uuid,text)','EXECUTE') THEN
    RAISE EXCEPTION 'UNGUARDED_NUMBERING_ACCESS';
  END IF;
  IF EXISTS (SELECT FROM p6one_delivery.counters WHERE entity_type IN ('bl','bdf')) THEN
    RAISE EXCEPTION 'NUMBER_ALLOCATED_AT_INSTALLATION';
  END IF;
  INSERT INTO public.finance_billing_document_drafts VALUES (org,doc_a,'bl',1), (org,doc_b,'bl',1), (other,doc_c,'bl',1);
  INSERT INTO p6one_billing_drafts.issued_references (organization_id,draft_id,draft_version,document_type,reference)
    VALUES (org,doc_a,1,'bl','BL-'||y||'-008');
  INSERT INTO p6one_delivery.counters VALUES (org,'bl',y::int-1,999,'BL',3);
  IF p6one_delivery.next_number(org,'bl') <> 'BL-'||y||'-009'
     OR p6one_delivery.next_number(other,'bl') <> 'BL-'||y||'-001'
     OR p6one_delivery.next_number(org,'bdf') <> 'BFA-'||y||'-001' THEN
    RAISE EXCEPTION 'HISTORICAL_OR_SCOPE_COLLISION';
  END IF;
  BEGIN
    INSERT INTO p6one_billing_drafts.issued_references (organization_id,draft_id,draft_version,document_type,reference)
      VALUES(org,doc_b,1,'bl','BL-'||y||'-008');
    RAISE EXCEPTION 'DUPLICATE_ISSUED_REFERENCE_ACCEPTED';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO p6one_billing_drafts.issued_references (organization_id,draft_id,draft_version,document_type,reference)
      VALUES(org,doc_a,1,'bl','BL-'||y||'-004');
    RAISE EXCEPTION 'SECOND_REFERENCE_FOR_SAME_DRAFT';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO p6one_billing_drafts.issued_references (organization_id,draft_id,draft_version,document_type,reference)
      VALUES(org,doc_b,1,'bdf','BFA-'||y||'-010');
    RAISE EXCEPTION 'WRONG_DRAFT_KIND_ACCEPTED';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM<>'BILLING_ISSUED_REFERENCE_DRAFT_MISMATCH' THEN RAISE;END IF;
  END;
  BEGIN
    INSERT INTO p6one_billing_drafts.issued_references (organization_id,draft_id,draft_version,document_type,reference)
      VALUES(org,doc_b,2,'bl','BL-'||y||'-010');
    RAISE EXCEPTION 'WRONG_DRAFT_VERSION_ACCEPTED';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM<>'BILLING_ISSUED_REFERENCE_DRAFT_MISMATCH' THEN RAISE;END IF;
  END;
  BEGIN
    DELETE FROM p6one_billing_drafts.issued_references WHERE organization_id=org AND draft_id=doc_a;
    RAISE EXCEPTION 'ISSUED_REFERENCE_DELETABLE';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM<>'BILLING_ISSUED_REFERENCE_IMMUTABLE' THEN RAISE;END IF;
  END;
  BEGIN
    UPDATE p6one_billing_drafts.issued_references SET reference='BL-'||y||'-010' WHERE organization_id=org AND draft_id=doc_a;
    RAISE EXCEPTION 'ISSUED_REFERENCE_MUTABLE';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM<>'BILLING_ISSUED_REFERENCE_IMMUTABLE' THEN RAISE;END IF;
  END;
  BEGIN
    INSERT INTO p6one_delivery.number_policies VALUES (org,'order','ANNUAL','BFA');
    RAISE EXCEPTION 'RESERVED_PREFIX_ACCEPTED';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    PERFORM p6one_delivery.next_number(org,'bfa');
    RAISE EXCEPTION 'SECOND_BDF_SERIES_ACCEPTED';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM<>'NUMBERING_UNKNOWN_TYPE' THEN RAISE;END IF;
  END;
  INSERT INTO p6one_delivery.counters VALUES(full_org,'bdf',y::int,998,'BFA',3);
  number := p6one_delivery.next_number(full_org,'bdf');
  IF number <> 'BFA-'||y||'-999' THEN RAISE EXCEPTION 'INVALID_LAST_REFERENCE %',number; END IF;
  BEGIN
    PERFORM p6one_delivery.next_number(full_org,'bdf');
    RAISE EXCEPTION 'OVERFLOW_ACCEPTED';
  EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM<>'NUMBERING_LIMIT_REACHED' THEN RAISE;END IF;
  END;
  BEGIN
    number := p6one_delivery.next_number(org,'bdf');
    IF number <> 'BFA-'||y||'-002' THEN RAISE EXCEPTION 'UNEXPECTED_ROLLBACK_NUMBER'; END IF;
    RAISE EXCEPTION 'SYNTHETIC_ISSUANCE_FAILED';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'SYNTHETIC_ISSUANCE_FAILED' THEN RAISE;END IF;
  END;
  IF (SELECT counter FROM p6one_delivery.counters WHERE organization_id=org AND entity_type='bdf' AND year=y::int)<>1 THEN
    RAISE EXCEPTION 'FAILED_ISSUANCE_CONSUMED_COUNTER';
  END IF;
  IF p6one_delivery.next_number(org,'order') <> 'ORDER-'||y||'-001' THEN
    RAISE EXCEPTION 'CANONICAL_ORDER_REGRESSION';
  END IF;
  RAISE NOTICE 'PASS BL/BFA: historical high water, tenant/year/type, 999, cancellation/immutability, ACL, rollback and canonical order';
END
$test$;
ROLLBACK;
