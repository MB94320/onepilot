\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL instance.
\set billing_bl_keep_public on
\ir ../../../../tests/business-completion/billing-bl-acceptance.pg.sql

CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
 AS $auth$ SELECT jsonb_build_object('aal',coalesce(current_setting('p6one.test_jwt_aal',true),'aal2')) $auth$;

ALTER TABLE public.platform_document_catalog ADD COLUMN phase text, ADD COLUMN version text;
ALTER TABLE public.document_versions ADD COLUMN classification text;
ALTER TABLE storage.objects ADD COLUMN owner_id text;
ALTER TABLE storage.objects ALTER COLUMN version SET DEFAULT 'fixture';
CREATE TABLE public.canonical_status_registry(status_key text PRIMARY KEY);
INSERT INTO public.canonical_status_registry VALUES ('PENDING');
INSERT INTO storage.buckets VALUES ('p6one-demo360-private',false);
ALTER TABLE public.platform_document_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage,auth,p6one_session_read TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.platform_document_catalog,public.document_versions,storage.objects TO authenticated;
CREATE POLICY fixture_documents_broad ON public.platform_document_catalog FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_versions_broad ON public.document_versions FOR ALL TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_storage_read ON storage.objects FOR SELECT TO authenticated USING (true);
CREATE POLICY fixture_storage_write ON storage.objects FOR UPDATE TO authenticated USING (true) WITH CHECK(true);
CREATE POLICY fixture_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(owner_id='historical-writer');
\ir finance-billing-bl-evidence-diagnostic.sql
\ir finance-billing-bl-evidence-intake.sql

BEGIN;
CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid, module text, permission text, scope text DEFAULT null, target uuid DEFAULT null)
 RETURNS boolean LANGUAGE sql STABLE AS $fixture$
 SELECT public.is_organization_member(org)
   AND (permission<>'APPROVE' OR current_setting('p6one.test_approval',true)='yes')
   AND (module<>'finance' OR permission<>'READ' OR current_setting('p6one.test_finance_read',true)='yes')
   AND CASE
     WHEN module='documents' AND permission='READ' THEN current_setting('p6one.test_document_read',true)='yes'
       AND (target IS NULL OR target::text IS DISTINCT FROM current_setting('p6one.test_hidden_document',true))
     WHEN module='documents' AND permission='WRITE' THEN current_setting('p6one.test_document_write',true)='yes'
     ELSE true
   END
$fixture$;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_jwt_aal='aal2';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL p6one.test_approval='yes';
SET LOCAL p6one.test_document_read='yes';
SET LOCAL p6one.test_document_write='yes';
SET LOCAL p6one.test_finance_read='yes';
SET LOCAL p6one.test_exact_scope='yes';
\if :{?billing_bl_evidence_linked_fixture}
SET LOCAL p6one.test_linked_evidence='yes';
INSERT INTO public.commercial_documents VALUES ('10000000-0000-0000-0000-000000000031','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000021','order','ORDER-A','ACTIVE');
INSERT INTO p6one_delivery.costing_versions VALUES ('10000000-0000-0000-0000-000000000041','10000000-0000-0000-0000-000000000001','EUR');
INSERT INTO p6one_delivery.order_versions VALUES ('10000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000031','10000000-0000-0000-0000-000000000041','[{"id":"10000000-0000-0000-0000-000000000061","lot":"A"}]','PUBLISHED',1);
INSERT INTO public.project_projects (id,organization_id,currency,source_snapshot,code)
 VALUES ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR',
 '{"third_party_id":"10000000-0000-0000-0000-000000000021","order_version_id":"10000000-0000-0000-0000-000000000051"}','PRJ-2026-001');
\endif
CREATE TEMP TABLE fixture_proof_operation (data jsonb);
GRANT ALL ON fixture_proof_operation TO authenticated;
SET LOCAL ROLE authenticated;
DO $proof$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_draft uuid;
 v_ref text;
 v_data jsonb;
 v_result jsonb;
 v_doc uuid;
 v_version uuid;
 v_request uuid:=gen_random_uuid();
BEGIN
 v_draft:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,
 CASE WHEN current_setting('p6one.test_linked_evidence',true)='yes' THEN
   '{"kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"description":"Une journée","quantity":"1","unit":"day","unitPriceExcludingTax":"100","projectId":"10000000-0000-0000-0000-000000000071","orderId":"10000000-0000-0000-0000-000000000031","orderLineId":"10000000-0000-0000-0000-000000000061"}]}'::jsonb
 ELSE
   '{"kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"description":"Une journée","quantity":"1","unit":"day","unitPriceExcludingTax":"100"}]}'::jsonb
 END)->>'id')::uuid;
 v_ref:=public.p6one_billing_document_issue_bl(v_tenant,v_draft,1)->>'reference';
 -- Uploaders need Finance READ and GED WRITE. Approval remains a distinct action.
 PERFORM set_config('p6one.test_approval','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_bl_acceptance_proofs(v_tenant,v_ref);
  RAISE EXCEPTION 'Uploader unexpectedly accessed the approval route';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref) IS DISTINCT FROM
    jsonb_build_object('reference',v_ref,'status','document_unavailable') THEN RAISE EXCEPTION 'Missing proof diagnostic failed'; END IF;
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref);
  RAISE EXCEPTION 'AAL1 diagnostic allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_prepare_bl_evidence_intake(v_tenant,v_ref,v_request);
  RAISE EXCEPTION 'AAL1 reservation allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_jwt_aal','aal1',true);
 PERFORM p6one_session_read.require_active(true);
 BEGIN
  PERFORM public.p6one_billing_document_prepare_bl_evidence_intake(v_tenant,v_ref,v_request);
  RAISE EXCEPTION 'AAL1 without an active factor passed explicit intake guard';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref);
  RAISE EXCEPTION 'AAL1 without an active factor passed explicit diagnostic guard';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_jwt_aal','aal2',true);
 PERFORM set_config('p6one.test_document_write','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_prepare_bl_evidence_intake(v_tenant,v_ref,v_request);
  RAISE EXCEPTION 'Missing GED WRITE allowed reservation';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref);
  RAISE EXCEPTION 'Missing GED WRITE allowed diagnostic';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_document_write','yes',true);
 PERFORM set_config('p6one.test_finance_read','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref);
  RAISE EXCEPTION 'Missing Finance READ allowed diagnostic';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_finance_read','yes',true);
 v_data:=public.p6one_billing_document_prepare_bl_evidence_intake(v_tenant,v_ref,v_request);
 v_doc:=(v_data->>'documentId')::uuid;
 v_version:=(v_data->>'versionId')::uuid;
 IF public.p6one_billing_document_prepare_bl_evidence_intake(v_tenant,v_ref,v_request) IS DISTINCT FROM v_data
 THEN RAISE EXCEPTION 'Reservation is not idempotent'; END IF;
 IF public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref)->>'status'<>'review_required'
 THEN RAISE EXCEPTION 'Reservation was misclassified'; END IF;
 PERFORM set_config('p6one.test_document_read','no',true);
 IF public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref) IS DISTINCT FROM
    jsonb_build_object('reference',v_ref,'status','document_unavailable')
 THEN RAISE EXCEPTION 'Diagnostic leaked inaccessible files'; END IF;
 PERFORM set_config('p6one.test_document_read','yes',true);
 PERFORM set_config('p6one.test_hidden_document',v_version::text,true);
 IF public.p6one_billing_document_bl_evidence_diagnostic(v_tenant,v_ref) IS DISTINCT FROM
    jsonb_build_object('reference',v_ref,'status','version_unavailable')
 THEN RAISE EXCEPTION 'Diagnostic leaked inaccessible versions'; END IF;
 PERFORM set_config('p6one.test_hidden_document','',true);

 BEGIN
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
   VALUES(v_data->>'bucket',v_data->>'path','historical-writer','{}');
  RAISE EXCEPTION 'Another actor reserved path accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_jwt_aal','aal1',true);
 BEGIN
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
   VALUES(v_data->>'bucket',v_data->>'path',auth.uid()::text,'{"mimetype":"application/pdf","size":1000}');
  RAISE EXCEPTION 'AAL1 without an active factor bypassed Storage intake guard';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_jwt_aal','aal2',true);
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
   VALUES(v_data->>'bucket',v_data->>'path',auth.uid()::text,'{"mimetype":"application/pdf","size":1000}');
 IF public.p6one_billing_document_prepare_bl_evidence_intake(v_tenant,v_ref,v_request)->>'status'<>'uploaded_unverified'
 THEN RAISE EXCEPTION 'Retry did not observe the file without approving'; END IF;
 UPDATE storage.objects SET metadata='{}' WHERE name=v_data->>'path';
 IF FOUND THEN RAISE EXCEPTION 'Upload overwrite allowed'; END IF;
 UPDATE public.platform_document_catalog SET status='approved' WHERE id=v_doc;
 IF FOUND THEN RAISE EXCEPTION 'Generic catalogue approval allowed'; END IF;
 UPDATE public.document_versions SET status='ACTIVE' WHERE id=v_version;
 IF FOUND THEN RAISE EXCEPTION 'Generic version activation allowed'; END IF;
 PERFORM set_config('p6one.test_approval','yes',true);
 v_result:=public.p6one_billing_document_bl_acceptance_proofs(v_tenant,v_ref);
 IF v_result->'proofs' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'An uploaded draft became proof'; END IF;
 INSERT INTO fixture_proof_operation VALUES(v_data||jsonb_build_object('reference',v_ref,'request',v_request));
END
$proof$;
COMMIT;

\if :{?billing_bl_evidence_keep}
\else
\ir finance-billing-bl-evidence-intake-disable.sql
DO $test$
BEGIN
 IF NOT EXISTS (SELECT FROM storage.objects o JOIN fixture_proof_operation f ON o.name=f.data->>'path')
    OR NOT EXISTS (SELECT FROM public.document_versions v JOIN fixture_proof_operation f
                   ON v.id=(f.data->>'versionId')::uuid WHERE v.status='PENDING')
    OR has_function_privilege('authenticated','public.p6one_billing_document_prepare_bl_evidence_intake(uuid,text,uuid)','EXECUTE')
    OR NOT EXISTS (SELECT FROM public.canonical_audit_events WHERE action_key='billing_bl.prepare_evidence_intake')
 THEN RAISE EXCEPTION 'Disable removed artifacts or left reservation enabled'; END IF;
END
$test$;
\ir finance-billing-bl-evidence-diagnostic-rollback.sql
SELECT 'BL_EVIDENCE_INTAKE AND DIAGNOSTIC QUALIFIED' AS proof;
\endif
