\set ON_ERROR_STOP on
-- Run only against an empty disposable PostgreSQL instance.
\set billing_bl_keep_public on
\ir billing-bl-acceptance.pg.sql
\unset billing_bl_keep_public
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bdf-issue.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-register.sql

BEGIN;
CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(org uuid, scope text, cmd text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT scope='finance.billing' AND cmd IN ('create','edit','view','export') AND public.is_organization_member(org)
   AND current_setting('p6one.test_exact_scope',true)='yes' $$;
CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid, module text, permission text, scope text DEFAULT null, target uuid DEFAULT null)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(org)
   AND (permission<>'APPROVE' OR current_setting('p6one.test_approval',true)='yes')
   AND (permission<>'EXPORT' OR current_setting('p6one.test_export',true)='yes')
   AND (module<>'documents' OR current_setting('p6one.test_document_read',true)='yes') $$;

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
 v_bl text:='BL-'||extract(year FROM current_date)::integer||'-002';
 v_input jsonb:='{"kind":"bdf","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"description":"Allocation partielle","quantity":"0.3","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_allocations jsonb:=jsonb_build_array(jsonb_build_object('blReference',v_bl,'blLineNumber',1));
 v_too_much uuid;
 v_draft uuid;
 v_receipt jsonb;
BEGIN
 IF public.p6one_billing_document_bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '4000'
 THEN RAISE EXCEPTION 'Public BL balance cannot feed the BdF confirmation'; END IF;
 v_draft:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 v_too_much:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,
   jsonb_set(v_input,'{lines,0,quantity}','"0.6"'))->>'id')::uuid;
 BEGIN
  PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_too_much,1,v_allocations);
  RAISE EXCEPTION 'BDF issued beyond accepted balance';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'BDF_EXCEEDS_BL_AVAILABILITY' THEN RAISE; END IF;
 END;
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_draft,1,v_allocations);
  RAISE EXCEPTION 'BDF issued with AAL1';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_approval','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_draft,1,v_allocations);
  RAISE EXCEPTION 'BDF issued without approval';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_approval','yes',true);
 IF public.p6one_billing_document_bdf_issue_state(v_tenant,v_draft)->>'canIssue' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Eligible BdF cannot issue'; END IF;
 v_receipt:=public.p6one_billing_document_issue_bdf(v_tenant,v_draft,1,v_allocations);
 IF v_receipt->>'reference' !~ '^BFA-[0-9]{4}-006$'
   OR v_receipt IS DISTINCT FROM public.p6one_billing_document_issue_bdf(v_tenant,v_draft,1,v_allocations)
   OR public.p6one_billing_document_bdf_issue_state(v_tenant,v_draft)->>'reference' IS DISTINCT FROM v_receipt->>'reference'
 THEN RAISE EXCEPTION 'BDF number skipped or issuance retry changed'; END IF;
 IF public.p6one_billing_document_bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '1000'
    OR NOT EXISTS(
      SELECT FROM jsonb_array_elements(public.p6one_billing_document_register(v_tenant,'bdf')->'rows') doc
      WHERE doc->>'id'=v_draft::text AND doc->>'status'='issued' AND doc->>'reference'=v_receipt->>'reference'
    )
 THEN RAISE EXCEPTION 'Public balance or register did not reflect the committed BdF path'; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_draft,1,jsonb_set(v_allocations,'{0,blLineNumber}','2'));
  RAISE EXCEPTION 'BDF reissued with different mapping';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'BDF_ISSUE_ALLOCATION_CHANGED' THEN RAISE; END IF;
 END;
 PERFORM set_config('p6one.test_export','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_bdf_snapshot(v_tenant,v_draft);
  RAISE EXCEPTION 'BDF exported without rights';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_export','yes',true);
 IF public.p6one_billing_document_bdf_snapshot(v_tenant,v_draft)#>>'{lines,0,totalCents}' IS DISTINCT FROM '3000'
  OR public.p6one_billing_document_bdf_snapshot(v_tenant,v_draft)->'blAllocations' IS DISTINCT FROM v_allocations
 THEN RAISE EXCEPTION 'BDF did not freeze the agreed amount and mapping'; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_draft_save(v_tenant,v_draft,1,v_input);
  RAISE EXCEPTION 'Issued BDF draft editable';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END
$receipts$;

RESET ROLE;
DO $proof$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_bl text:='BL-'||extract(year FROM current_date)::integer||'-002';
BEGIN
 IF p6one_billing_drafts.bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '1000'
   OR (SELECT count(*) FROM p6one_billing_drafts.bdf_line_allocations WHERE bl_reference=v_bl)<>2
   OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='billing_draft.issue' AND metadata->>'kind'='bdf')<>1
   OR has_function_privilege('anon','public.p6one_billing_document_issue_bdf(uuid,uuid,integer,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Incorrect balance, duplicate allocation or weak ACL'; END IF;
END
$proof$;
COMMIT;
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bdf-register-related-bl.sql
BEGIN;
-- Simulate loss of just the BL's canonical authority while the BdF remains visible.
DO $withdraw$
DECLARE v_definition text:=replace(pg_get_functiondef('p6one_billing_drafts.read_accepted_bl_source(uuid,text,boolean)'::regprocedure),E'\r\n',E'\n');
BEGIN
 IF strpos(v_definition,E'BEGIN\n')=0 THEN RAISE EXCEPTION 'Missing BL reader fixture anchor'; END IF;
 EXECUTE replace(v_definition,E'BEGIN\n',$guard$BEGIN
 IF current_setting('p6one.test_related_bl_refused',true)=p_reference THEN
   RAISE EXCEPTION 'Fixture denial of exact BL' USING ERRCODE='42501';
 END IF;
$guard$);
END
$withdraw$;
SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL p6one.test_export='no';
DO $related$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_bl text:='BL-'||extract(year FROM current_date)::integer||'-002';
 v_bdf text:='BFA-'||extract(year FROM current_date)::integer||'-006';
 v_page jsonb;
BEGIN
 v_page:=public.p6one_billing_document_register(v_tenant,'bdf');
 IF NOT EXISTS (SELECT FROM jsonb_array_elements(v_page->'rows') row
  WHERE row->>'reference'=v_bdf AND row->'relatedDeliveryReferences'=jsonb_build_array(v_bl)
    AND row->>'totalCents'='3000' AND NOT (row ? 'blAllocations'))
  OR EXISTS (SELECT FROM jsonb_array_elements(v_page->'rows') row
    WHERE row->>'status'<>'issued' AND row ? 'relatedDeliveryReferences')
 THEN RAISE EXCEPTION 'Author register must show only eligible official BL references and preserve totals'; END IF;
 PERFORM set_config('p6one.test_related_bl_refused',v_bl,true);
 v_page:=public.p6one_billing_document_register(v_tenant,'bdf');
 IF NOT EXISTS (SELECT FROM jsonb_array_elements(v_page->'rows') row
  WHERE row->>'reference'=v_bdf AND NOT (row ? 'relatedDeliveryReferences'))
 THEN RAISE EXCEPTION 'Loss of BL authority must conceal the link and preserve the visible BdF'; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_register('10000000-0000-0000-0000-000000000002','bdf');
  RAISE EXCEPTION 'Foreign tenant BdF register allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$related$;
ROLLBACK;
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bdf-register-related-bl-rollback.sql
DO $links_preserved$
BEGIN
 IF (SELECT count(*) FROM p6one_billing_drafts.bdf_line_allocations)<>4
  OR EXISTS (SELECT FROM pg_proc WHERE oid='p6one_billing_drafts.read_register(uuid,text,uuid,integer)'::regprocedure
    AND prosrc LIKE '%relatedDeliveryReferences%')
 THEN RAISE EXCEPTION 'Projection rollback changed an allocation or left the projection'; END IF;
 RAISE NOTICE 'PASS exact author BdF link, independent BL authority, unchanged immutable allocations and rollback';
END
$links_preserved$;

\if :{?billing_reference_width}
\ir billing-reference-width.pg.sql
\elif :{?billing_tenant_mode}
\ir billing-tenant-mode.pg.sql
\else
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bdf-issue-disable.sql
DO $rollback$
BEGIN
 IF (SELECT count(*) FROM p6one_billing_drafts.issued_references WHERE document_type='bdf')<>6
   OR has_function_privilege('authenticated','public.p6one_billing_document_issue_bdf(uuid,uuid,integer,jsonb)','EXECUTE')
   OR has_function_privilege('authenticated','public.p6one_billing_document_bdf_snapshot(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'BDF disable did not preserve the references or revoke access'; END IF;
 RAISE NOTICE 'PASS atomic partial BdF issuance, snapshot, idempotency, exact balance, ACL and rollback';
END
$rollback$;

-- Disable the successor before disabling the acceptance and allocation surface.
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bl-acceptance-disable.sql
DO $all_disabled$
BEGIN
 IF (SELECT count(*) FROM p6one_billing_drafts.bl_acceptances)<>2
   OR (SELECT count(*) FROM p6one_billing_drafts.bdf_line_allocations)<>4
   OR has_function_privilege('authenticated','public.p6one_billing_document_bl_availability(uuid,text)','EXECUTE')
   OR has_function_privilege('authenticated','public.p6one_billing_document_attest_bl_acceptance(uuid,text,uuid,uuid,date,text)','EXECUTE')
   OR NOT has_function_privilege('authenticated','public.p6one_billing_document_register(uuid,text,uuid,integer)','EXECUTE')
 THEN RAISE EXCEPTION 'Combined disable lost records or left a gated action exposed'; END IF;
 RAISE NOTICE 'PASS disabling BdF then BL acceptance retains evidence, allocations and register availability';
END
$all_disabled$;

BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
DO $list_after_disable$
DECLARE
 v_page jsonb:=public.p6one_billing_document_register('10000000-0000-0000-0000-000000000001','bdf');
BEGIN
 IF jsonb_array_length(v_page->'rows')=0 OR EXISTS (
   SELECT FROM jsonb_array_elements(v_page->'rows') doc
   WHERE doc->>'status' IS DISTINCT FROM 'unavailable' OR doc ? 'reference'
 ) THEN RAISE EXCEPTION 'Register leaked issuance data after disabling its canonical source'; END IF;
 RAISE NOTICE 'PASS register keeps document reading and withholds issuance metadata after disable';
END
$list_after_disable$;
ROLLBACK;
\endif
