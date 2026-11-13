BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';actor uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';ptf uuid:='b83a10b9-7935-4089-890d-a2e45b347caf';
 request uuid:=gen_random_uuid();result jsonb;doc_id uuid;before_docs jsonb;before_ptf jsonb;detail jsonb;
BEGIN
 SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]') INTO before_docs FROM public.document_versions d WHERE organization_id=tenant AND metadata->>'source'='LOT6B_GENERATED';
 SELECT to_jsonb(v) INTO before_ptf FROM p6one_delivery.ptf_versions v WHERE id=ptf;
 IF has_function_privilege('authenticated','p6one_delivery.generate_ptf_client_document(uuid,uuid,uuid,jsonb,text)','EXECUTE') OR has_function_privilege('anon','public.p6_ptf_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'DIRECT_ACCESS_LEAK';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''GENERATE_PTF_CLIENT_DOCUMENT'',gen_random_uuid(),%L,''{}'',''Cross tenant'')','a5700000-0000-4000-8000-000000000002',ptf),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''GENERATE_PTF_CLIENT_DOCUMENT'',gen_random_uuid(),%L,''{}'',''Brouillon historique'')',tenant,'eea6f739-bbf1-4d0c-91fc-7c1115c1adf0'),'PTF_DOCUMENT_APPROVED_CURRENT_REQUIRED');
 result:=public.p6_ptf_command(tenant,'GENERATE_PTF_CLIENT_DOCUMENT',request,ptf,'{}','QA PDF PTF approuvée');doc_id:=(result->>'documentId')::uuid;
 IF public.p6_ptf_command(tenant,'GENERATE_PTF_CLIENT_DOCUMENT',request,ptf,'{}','QA PDF PTF approuvée')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''GENERATE_PTF_CLIENT_DOCUMENT'',%L,%L,''{}'',''Changed reason'')',tenant,request,ptf),'IDEMPOTENCY_CONFLICT');
 IF public.p6_generated_document(tenant,doc_id,NULL,NULL,NULL,NULL)<>result THEN RAISE EXCEPTION 'FROZEN_SECOND_READ_DIFFERS';END IF;
 detail:=public.p6_ptf_detail(tenant,'77ee3691-9f45-4052-b48a-1a449d25ea92');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(detail->'generatedDocuments')d WHERE d->>'id'=doc_id::text AND d->>'ptfVersionId'=ptf::text) THEN RAISE EXCEPTION 'PTF_DOCUMENT_NOT_DISCOVERABLE';END IF;
 PERFORM pg_temp.expect_deny(format('UPDATE public.document_versions SET metadata=metadata||''{"tampered":true}'' WHERE document_id=%L',doc_id),'GENERATED_DOCUMENT_IMMUTABLE');
 RESET ROLE;
 IF (result->'pdfData') ?| ARRAY['costMinor','marginMinor','risks','assumptions'] OR EXISTS(SELECT 1 FROM jsonb_array_elements(result->'pdfData'->'lines')l WHERE l?'unitCost') THEN RAISE EXCEPTION 'CLIENT_ECONOMIC_LEAK';END IF;
 IF result->'pdfData'->>'validUntil'<>'2026-12-31' OR result->'pdfData'->'ptf'->>'id'<>ptf::text OR NOT (result->'pdfData'->'ptf'->>'isFixture')::boolean OR result->'pdfData'->'ptf'->'content'->>'deliveries' NOT LIKE '%26/02/2027%' THEN RAISE EXCEPTION 'REAL_SOURCE_OR_QA_FLAG_MISSING';END IF;
 IF (SELECT to_jsonb(v) FROM p6one_delivery.ptf_versions v WHERE id=ptf)<>before_ptf OR (SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]') FROM public.document_versions d WHERE organization_id=tenant AND metadata->>'source'='LOT6B_GENERATED')<>before_docs THEN RAISE EXCEPTION 'HISTORICAL_SOURCE_CHANGED';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=doc_id AND actor_user_id=actor AND action_key='GENERATE_PTF_CLIENT_DOCUMENT' AND occurred_at IS NOT NULL) THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
 PERFORM set_config('request.jwt.claims','{"sub":"15100175-5ce3-4e72-bd54-d4f9edf5f21f","role":"authenticated","aal":"aal1"}',true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_generated_document(%L,%L,NULL,NULL,NULL,NULL)',tenant,doc_id),'ROLE_DENIED');
 RESET ROLE;
 RAISE NOTICE 'PTF_CLIENT_DOCUMENT_CANONICAL_SOURCE_IMMUTABILITY_CONFIDENTIALITY_SECURITY_PASS';
END $$;
ROLLBACK;
