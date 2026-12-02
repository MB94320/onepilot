-- Run through billing-bdf-issue.ps1 -ReferenceWidth against disposable PostgreSQL.
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-reference-width.sql

BEGIN;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL p6one.test_document_read='yes';
SET LOCAL p6one.test_approval='yes';
SET LOCAL p6one.test_export='yes';
DO $qualification$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_other uuid:='10000000-0000-0000-0000-000000000002';
 v_doc uuid:='10000000-0000-0000-0000-000000000180';
 v_version uuid:='10000000-0000-0000-0000-000000000181';
 v_owner uuid:='10000000-0000-0000-0000-000000000011';
 v_year integer:=extract(year FROM current_date);
 v_bl jsonb:='{"kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"description":"Wide issue","quantity":"2","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_bdf jsonb:=jsonb_set(jsonb_set(v_bl,'{kind}','"bdf"'),'{lines,0,quantity}','"1"');
 v_bl_999 uuid;
 v_bl_1000 uuid;
 v_bdf_999 uuid;
 v_bdf_1000 uuid;
 v_bl_ref text:='BL-'||v_year||'-1000';
 v_bdf_ref text:='BFA-'||v_year||'-1000';
 v_allocations jsonb:=jsonb_build_array(jsonb_build_object('blReference',v_bl_ref,'blLineNumber',1));
 v_object text:=v_tenant::text||'/'||v_doc::text||'/'||v_version::text||'/proof.pdf';
BEGIN
 IF NOT p6one_billing_drafts.valid_official_reference('BFA-2026-2147483647','bdf')
   OR p6one_billing_drafts.valid_official_reference('BFA-2026-2147483648','bdf')
   OR p6one_billing_drafts.valid_official_reference('BL-2026-000','bl')
   OR p6one_billing_drafts.valid_official_reference('BL-2026-0999','bl')
   OR has_function_privilege('authenticated','p6one_delivery.next_number(uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Invalid reference range or allocator ACL'; END IF;

 UPDATE p6one_delivery.counters SET counter=998
  WHERE organization_id=v_tenant AND entity_type IN ('bl','bdf') AND year=v_year;
 SET LOCAL ROLE authenticated;
 v_bl_999:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_bl)->>'id')::uuid;
 v_bl_1000:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_bl)->>'id')::uuid;
 IF public.p6one_billing_document_issue_bl(v_tenant,v_bl_999,1)->>'reference' IS DISTINCT FROM 'BL-'||v_year||'-999'
   OR public.p6one_billing_document_issue_bl(v_tenant,v_bl_1000,1)->>'reference' IS DISTINCT FROM v_bl_ref
   OR public.p6one_billing_document_bl_availability(v_tenant,v_bl_ref)->>'state' IS DISTINCT FROM 'awaiting_acceptance'
 THEN RAISE EXCEPTION 'Official BL 999 to 1000 or exact availability reference failed'; END IF;
 RESET ROLE;

 INSERT INTO public.platform_document_catalog (id,organization_id,module_key,category,source_reference,status,file_format)
 VALUES(v_doc,v_tenant,'finance','bl_client_acceptance',v_bl_1000::text,'approved','PDF');
 INSERT INTO public.document_versions VALUES (v_version,v_tenant,v_doc,1,
   jsonb_build_object('privateFileReference','storage://synthetic-private/'||v_object),'ACTIVE');
 INSERT INTO storage.objects(bucket_id,name,version,metadata)
 VALUES('synthetic-private',v_object,'wide-fixture','{"mimetype":"application/pdf","size":1000}');

 SET LOCAL ROLE authenticated;
 PERFORM public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_bl_ref,v_doc,v_version,current_date,'Fixture client');
 v_bdf_999:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_bdf)->>'id')::uuid;
 v_bdf_1000:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_bdf)->>'id')::uuid;
 IF public.p6one_billing_document_issue_bdf(v_tenant,v_bdf_999,1,v_allocations)->>'reference' IS DISTINCT FROM 'BFA-'||v_year||'-999'
   OR public.p6one_billing_document_issue_bdf(v_tenant,v_bdf_1000,1,v_allocations)->>'reference' IS DISTINCT FROM v_bdf_ref
   OR public.p6one_billing_document_bdf_snapshot(v_tenant,v_bdf_1000)->>'reference' IS DISTINCT FROM v_bdf_ref
   OR public.p6one_billing_document_bl_availability(v_tenant,v_bl_ref)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '0'
 THEN RAISE EXCEPTION 'Official BFA 999 to 1000, accepted source allocation or snapshot failed'; END IF;
 RESET ROLE;

 -- The historical reference remains authoritative when the counter lags.
 UPDATE p6one_delivery.counters SET counter=998
  WHERE organization_id=v_tenant AND entity_type='bl' AND year=v_year;
 IF p6one_delivery.next_number(v_tenant,'bl') IS DISTINCT FROM 'BL-'||v_year||'-1001'
   OR p6one_delivery.next_number(v_other,'bl') IS DISTINCT FROM 'BL-'||v_year||'-001'
 THEN RAISE EXCEPTION 'Wide high-water mark or tenant isolation failed'; END IF;
 INSERT INTO p6one_delivery.counters VALUES(v_tenant,'order',v_year,998,'ORDER',3);
 IF p6one_delivery.next_number(v_tenant,'order') IS DISTINCT FROM 'ORDER-'||v_year||'-999'
 THEN RAISE EXCEPTION 'Unrelated order sequence regressed'; END IF;
 BEGIN
   PERFORM p6one_delivery.next_number(v_tenant,'order');
   RAISE EXCEPTION 'Unrelated order sequence was widened';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM<>'NUMBERING_LIMIT_REACHED' THEN RAISE; END IF;
 END;
 PERFORM set_config('p6one.test_wide_bdf_id',v_bdf_1000::text,false);
 RAISE NOTICE 'PASS BL/BFA 999 to 1000 via actual commands, accepted-source allocation, PDF read, high water, tenant and unchanged order sequence';
END
$qualification$;
COMMIT;

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-reference-width-rollback.sql
DO $rollback$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_year integer:=extract(year FROM current_date);
 v_bdf uuid:=current_setting('p6one.test_wide_bdf_id')::uuid;
BEGIN
 BEGIN
   PERFORM p6one_delivery.next_number(v_tenant,'bl');
   RAISE EXCEPTION 'Rollback did not restore the former issuance ceiling';
 EXCEPTION WHEN invalid_parameter_value THEN
   IF SQLERRM<>'NUMBERING_LIMIT_REACHED' THEN RAISE; END IF;
 END;
 IF (SELECT counter FROM p6one_delivery.counters
     WHERE organization_id=v_tenant AND entity_type='bl' AND year=v_year)<>1001
 THEN RAISE EXCEPTION 'Rollback rewound a high-water mark'; END IF;
 PERFORM set_config('p6one.test_actor','10000000-0000-0000-0000-000000000011',true);
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 PERFORM set_config('p6one.test_customer_read','yes',true);
 PERFORM set_config('p6one.test_export','yes',true);
 SET LOCAL ROLE authenticated;
 IF public.p6one_billing_document_bl_availability(v_tenant,'BL-'||v_year||'-1000')->>'state' IS DISTINCT FROM 'accepted'
   OR public.p6one_billing_document_bdf_snapshot(v_tenant,v_bdf)->>'reference' IS DISTINCT FROM 'BFA-'||v_year||'-1000'
 THEN RAISE EXCEPTION 'Rollback hid or modified the issued wide reference'; END IF;
 RAISE NOTICE 'PASS rollback preserves wide issued documents and high water while restoring the previous issuance ceiling';
END
$rollback$;

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-reference-width-resume.sql
DO $resume$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_year integer:=extract(year FROM current_date);
BEGIN
 IF p6one_delivery.next_number(v_tenant,'bl') IS DISTINCT FROM 'BL-'||v_year||'-1002'
 THEN RAISE EXCEPTION 'Resume reused issued or consumed numbers'; END IF;
 RAISE NOTICE 'PASS resuming width retains and advances the same numbering high-water mark';
END
$resume$;
