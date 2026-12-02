\set ON_ERROR_STOP on
-- Run only against an empty disposable PostgreSQL instance; all GED files below
-- are synthetic Storage identities, not signed customer documents.
\ir billing-document-issue.pg.sql

CREATE TABLE public.platform_document_catalog (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, module_key text NOT NULL,
 category text NOT NULL, source_reference text, status text NOT NULL,
 file_format text NOT NULL, archived_at timestamptz,
 code text NOT NULL DEFAULT 'GED-BL-TEST', title text NOT NULL DEFAULT 'PDF de recette'
);
CREATE TABLE public.document_versions (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id),
 version_number integer NOT NULL, metadata jsonb NOT NULL, status text NOT NULL
);
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, public boolean NOT NULL);
CREATE TABLE storage.objects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text NOT NULL REFERENCES storage.buckets(id), name text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(), version text NOT NULL, metadata jsonb NOT NULL,
 UNIQUE(bucket_id,name)
);
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bl-acceptance.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bdf-allocation.sql

BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(org uuid, scope text, cmd text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT scope='finance.billing' AND cmd IN ('create','edit','view') AND public.is_organization_member(org)
   AND current_setting('p6one.test_exact_scope',true)='yes' $$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid, module text, permission text, scope text DEFAULT null, target uuid DEFAULT null)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(org)
   AND (permission<>'APPROVE' OR current_setting('p6one.test_approval',true)='yes')
   AND (module<>'documents' OR current_setting('p6one.test_document_read',true)='yes') $$;

INSERT INTO storage.buckets VALUES ('synthetic-private',false),('synthetic-public',true);
INSERT INTO public.platform_document_catalog VALUES
 ('10000000-0000-0000-0000-000000000101','10000000-0000-0000-0000-000000000001','finance','bl_client_acceptance',
 '10000000-0000-0000-0000-000000000091','approved','PDF',NULL),
 ('10000000-0000-0000-0000-000000000102','10000000-0000-0000-0000-000000000001','finance','bl_client_acceptance',
 '10000000-0000-0000-0000-000000000099','approved','PDF',NULL);
INSERT INTO public.document_versions
 SELECT version, '10000000-0000-0000-0000-000000000001',document,n,
  jsonb_build_object('privateFileReference','storage://'||bucket||'/10000000-0000-0000-0000-000000000001/'||document::text||'/'||version::text||'/proof.pdf'),
  'ACTIVE'
 FROM (VALUES
 ('10000000-0000-0000-0000-000000000111'::uuid,'10000000-0000-0000-0000-000000000101'::uuid,1,'synthetic-private'),
 ('10000000-0000-0000-0000-000000000112'::uuid,'10000000-0000-0000-0000-000000000101'::uuid,2,'synthetic-private'),
 ('10000000-0000-0000-0000-000000000113'::uuid,'10000000-0000-0000-0000-000000000102'::uuid,1,'synthetic-private'),
 ('10000000-0000-0000-0000-000000000114'::uuid,'10000000-0000-0000-0000-000000000101'::uuid,3,'synthetic-public')) AS fixture(version,document,n,bucket);
INSERT INTO storage.objects(bucket_id,name,version,metadata)
 SELECT split_part(metadata->>'privateFileReference','/',3), substring(metadata->>'privateFileReference' FROM '^storage://[^/]+/(.+)$'),
 'fixture-1','{"mimetype":"application/pdf","size":1000}' FROM public.document_versions
 WHERE id<>'10000000-0000-0000-0000-000000000112';

SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL p6one.test_document_read='yes';
SET LOCAL p6one.test_approval='yes';
DO $receipts$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_doc uuid:='10000000-0000-0000-0000-000000000101';
 v_version uuid:='10000000-0000-0000-0000-000000000111';
 v_reference text;
 v_data jsonb;
 v_proofs jsonb;
 v_bad record;
 v_date date:=(statement_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
 v_reference:=public.p6one_billing_document_issue_bl(v_tenant,'10000000-0000-0000-0000-000000000091',1)->>'reference';
 IF public.p6one_billing_document_bl_availability(v_tenant,v_reference)->>'state'<>'awaiting_acceptance'
 THEN RAISE EXCEPTION 'Unaccepted BL billable'; END IF;

 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_doc,v_version,v_date,'Client de recette');
  RAISE EXCEPTION 'AAL1 attestation accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 BEGIN
  PERFORM public.p6one_billing_document_bl_availability('10000000-0000-0000-0000-000000000002',v_reference);
  RAISE EXCEPTION 'Foreign availability accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_approval','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_doc,v_version,v_date,'Client de recette');
  RAISE EXCEPTION 'Attestation without approval accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_approval','yes',true);
 PERFORM set_config('p6one.test_document_read','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_doc,v_version,v_date,'Client de recette');
  RAISE EXCEPTION 'Attestation without document rights accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_document_read','yes',true);
 FOR v_bad IN SELECT * FROM (VALUES
   (v_doc,'10000000-0000-0000-0000-000000000112'::uuid),
   ('10000000-0000-0000-0000-000000000102'::uuid,'10000000-0000-0000-0000-000000000113'::uuid),
   (v_doc,'10000000-0000-0000-0000-000000000114'::uuid)) AS item(doc,version)
 LOOP
  BEGIN
   PERFORM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_bad.doc,v_bad.version,v_date,'Client de recette');
   RAISE EXCEPTION 'Invalid proof accepted';
  EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM<>'BL_ACCEPTANCE_EVIDENCE_UNCONFIRMED' THEN RAISE; END IF;
  END;
 END LOOP;

 v_proofs:=public.p6one_billing_document_bl_acceptance_proofs(v_tenant,v_reference);
 IF jsonb_array_length(v_proofs->'proofs')<>1
   OR v_proofs#>>'{proofs,0,versionId}' IS DISTINCT FROM v_version::text
 THEN RAISE EXCEPTION 'Invalid proof listed or valid proof missing'; END IF;
 v_data:=public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_doc,v_version,v_date,'Client de recette');
 IF v_data->>'proofKind' IS DISTINCT FROM 'client_document_attested'
    OR v_data IS DISTINCT FROM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_doc,v_version,v_date,'Client de recette')
    OR public.p6one_billing_document_bl_availability(v_tenant,v_reference)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '10000'
 THEN RAISE EXCEPTION 'Proof retry or remaining amount differs'; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_reference,v_doc,v_version,v_date,'Autre signataire');
  RAISE EXCEPTION 'Accepted evidence overwritten';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END
$receipts$;

RESET ROLE;
DO $allocations$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_bl text;
 v_bdf text;
 v_used text[]:=ARRAY[]::text[];
 v_doc uuid;
 v_base jsonb;
 v_amount numeric;
BEGIN
 SELECT receipt.reference,snapshot.snapshot INTO STRICT v_bl,v_base
 FROM p6one_billing_drafts.issued_references receipt
 JOIN p6one_billing_drafts.issued_snapshots snapshot USING(organization_id,reference);
 FOREACH v_amount IN ARRAY ARRAY[0.6,0.5,0.4] LOOP
  INSERT INTO public.finance_billing_document_drafts(organization_id,kind,client_id,currency,created_by)
   VALUES(v_tenant,'bdf',(v_base->>'clientId')::uuid,v_base->>'currency',auth.uid()) RETURNING id INTO v_doc;
  v_bdf:=p6one_delivery.next_number(v_tenant,'bdf');
  v_used:=array_append(v_used,v_bdf);
  INSERT INTO p6one_billing_drafts.issued_references(organization_id,draft_id,draft_version,document_type,reference)
   VALUES(v_tenant,v_doc,1,'bdf',v_bdf);
  INSERT INTO p6one_billing_drafts.issued_snapshots VALUES(v_tenant,v_bdf,jsonb_set(v_base,'{lines}',jsonb_build_array(
    (v_base#>'{lines,0}') || jsonb_build_object('quantity',v_amount::text,'totalCents',(10000*v_amount)::bigint))));
 END LOOP;
 PERFORM p6one_billing_drafts.reserve_bdf_line(v_tenant,v_bl,1,v_used[1],1);
 PERFORM p6one_billing_drafts.reserve_bdf_line(v_tenant,v_bl,1,v_used[1],1);
 IF p6one_billing_drafts.bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '4000'
 THEN RAISE EXCEPTION 'Partial amount not correctly deducted'; END IF;
 BEGIN
  PERFORM p6one_billing_drafts.reserve_bdf_line(v_tenant,v_bl,1,v_used[2],1);
  RAISE EXCEPTION 'Over-allocation accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM p6one_billing_drafts.reserve_bdf_line(v_tenant,v_bl,1,v_used[3],1);
 IF p6one_billing_drafts.bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '0'
   OR (SELECT count(*) FROM p6one_billing_drafts.bdf_line_allocations)<>2
   OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='billing_bl.attest_acceptance')<>1
   OR has_function_privilege('authenticated','p6one_billing_drafts.reserve_bdf_line(uuid,text,integer,text,integer)','EXECUTE')
   OR has_function_privilege('anon','public.p6one_billing_document_attest_bl_acceptance(uuid,text,uuid,uuid,date,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Idempotence or ACL not verified'; END IF;

 UPDATE storage.objects SET version='fixture-2',updated_at=statement_timestamp()
 WHERE name LIKE '%/10000000-0000-0000-0000-000000000111/%';
 IF p6one_billing_drafts.bl_availability(v_tenant,v_bl)->>'state'<>'evidence_changed'
 THEN RAISE EXCEPTION 'Replaced GED evidence kept billable'; END IF;
END
$allocations$;
COMMIT;
\if :{?billing_bl_keep_public}
\else
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bl-acceptance-disable.sql
DO $rollback$
BEGIN
 IF (SELECT count(*) FROM p6one_billing_drafts.bdf_line_allocations)<>2
   OR (SELECT count(*) FROM p6one_billing_drafts.bl_acceptances)<>1
   OR has_function_privilege('authenticated','public.p6one_billing_document_bl_availability(uuid,text)','EXECUTE')
   OR has_function_privilege('authenticated','public.p6one_billing_document_bl_acceptance_proofs(uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Disable failed to preserve evidence or ACL'; END IF;
 RAISE NOTICE 'PASS BL evidence binding and drift, case isolation, Finance rights, partial BdF allocations and disable';
END
$rollback$;
\endif


-- Separate committed fixture for two overlapping database transactions.
CREATE EXTENSION dblink;
BEGIN;
UPDATE storage.objects SET version='fixture-1',updated_at=(
 SELECT (evidence_binding->>'objectUpdatedAt')::timestamptz FROM p6one_billing_drafts.bl_acceptances)
 WHERE name LIKE '%/10000000-0000-0000-0000-000000000111/%';
INSERT INTO public.finance_billing_document_drafts(id,organization_id,kind,client_id,currency,created_by)
 VALUES ('10000000-0000-0000-0000-000000000092','10000000-0000-0000-0000-000000000001','bl',
   '10000000-0000-0000-0000-000000000021','EUR','10000000-0000-0000-0000-000000000011');
INSERT INTO public.finance_billing_document_draft_lines
 (organization_id,draft_id,line_number,description,quantity,unit,unit_price_excluding_tax)
 VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000092',1,'Race fixture',1,'day',100);
INSERT INTO public.platform_document_catalog VALUES (
 '10000000-0000-0000-0000-000000000103','10000000-0000-0000-0000-000000000001','finance','bl_client_acceptance',
 '10000000-0000-0000-0000-000000000092','approved','PDF',NULL);
INSERT INTO public.document_versions VALUES (
 '10000000-0000-0000-0000-000000000115','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000103',
 1,'{"privateFileReference":"storage://synthetic-private/10000000-0000-0000-0000-000000000001/10000000-0000-0000-0000-000000000103/10000000-0000-0000-0000-000000000115/proof.pdf"}','ACTIVE');
INSERT INTO storage.objects(bucket_id,name,version,metadata) VALUES (
 'synthetic-private','10000000-0000-0000-0000-000000000001/10000000-0000-0000-0000-000000000103/10000000-0000-0000-0000-000000000115/proof.pdf',
 'fixture-1','{"mimetype":"application/pdf","size":1000}');

DO $race_fixture$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_bl text;
 v_bdf text;
 v_draft uuid;
 v_base jsonb;
BEGIN
 PERFORM set_config('p6one.test_actor','10000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 PERFORM set_config('p6one.test_customer_read','yes',true);
 PERFORM set_config('p6one.test_document_read','yes',true);
 PERFORM set_config('p6one.test_approval','yes',true);
 v_bl:=p6one_billing_drafts.issue_bl(v_tenant,'10000000-0000-0000-0000-000000000092',1)->>'reference';
 PERFORM p6one_billing_drafts.attest_bl_acceptance(v_tenant,v_bl,'10000000-0000-0000-0000-000000000103',
  '10000000-0000-0000-0000-000000000115',(statement_timestamp() AT TIME ZONE 'UTC')::date,'Client de recette');
 SELECT snapshot INTO STRICT v_base FROM p6one_billing_drafts.issued_snapshots WHERE organization_id=v_tenant AND reference=v_bl;
 FOR i IN 1..2 LOOP
  INSERT INTO public.finance_billing_document_drafts(organization_id,kind,client_id,currency,created_by)
   VALUES(v_tenant,'bdf',(v_base->>'clientId')::uuid,v_base->>'currency',auth.uid()) RETURNING id INTO v_draft;
  v_bdf:=p6one_delivery.next_number(v_tenant,'bdf');
  INSERT INTO p6one_billing_drafts.issued_references(organization_id,draft_id,draft_version,document_type,reference)
   VALUES(v_tenant,v_draft,1,'bdf',v_bdf);
  INSERT INTO p6one_billing_drafts.issued_snapshots VALUES(v_tenant,v_bdf,jsonb_set(v_base,'{lines}',jsonb_build_array(
    (v_base#>'{lines,0}') || jsonb_build_object('quantity','0.6','totalCents',6000))));
 END LOOP;
END
$race_fixture$;
COMMIT;

CREATE FUNCTION public.test_bdf_reserve(p_tenant uuid,p_bl text,p_bdf text)
RETURNS text LANGUAGE plpgsql SET search_path=pg_catalog AS $race_result$
BEGIN
 PERFORM set_config('p6one.test_actor','10000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 PERFORM set_config('p6one.test_customer_read','yes',true);
 PERFORM set_config('p6one.test_approval','yes',true);
 PERFORM p6one_billing_drafts.reserve_bdf_line(p_tenant,p_bl,1,p_bdf,1);
 PERFORM pg_sleep(0.25);
 RETURN 'allocated';
EXCEPTION WHEN SQLSTATE 'PT409' THEN RETURN SQLERRM;
END
$race_result$;

DO $race$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_bl text;
 v_bdfs text[];
 v_one text;
 v_two text;
BEGIN
 SELECT reference INTO STRICT v_bl FROM p6one_billing_drafts.issued_references WHERE draft_id='10000000-0000-0000-0000-000000000092';
 SELECT array_agg(reference) INTO v_bdfs FROM (
  SELECT reference FROM p6one_billing_drafts.issued_references WHERE document_type='bdf' ORDER BY reference DESC LIMIT 2
 ) numbers;
 PERFORM public.dblink_connect('race_a','dbname='||current_database());
 PERFORM public.dblink_connect('race_b','dbname='||current_database());
 PERFORM public.dblink_send_query('race_a',format('SELECT public.test_bdf_reserve(%L,%L,%L)',v_tenant,v_bl,v_bdfs[1]));
 PERFORM public.dblink_send_query('race_b',format('SELECT public.test_bdf_reserve(%L,%L,%L)',v_tenant,v_bl,v_bdfs[2]));
 SELECT result INTO STRICT v_one FROM public.dblink_get_result('race_a') AS a(result text);
 SELECT result INTO STRICT v_two FROM public.dblink_get_result('race_b') AS b(result text);
 PERFORM public.dblink_disconnect('race_a');
 PERFORM public.dblink_disconnect('race_b');
 IF ARRAY[v_one,v_two] NOT IN (ARRAY['allocated','BDF_EXCEEDS_BL_AVAILABILITY'],ARRAY['BDF_EXCEEDS_BL_AVAILABILITY','allocated'])
  OR (SELECT count(*) FROM p6one_billing_drafts.bdf_line_allocations WHERE organization_id=v_tenant AND bl_reference=v_bl)<>1
 THEN RAISE EXCEPTION 'Concurrent allocations did not serialize: %, %',v_one,v_two; END IF;
 RAISE NOTICE 'PASS two competing partial allocations yield one booking and one balance refusal';
END
$race$;
