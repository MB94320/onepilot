\set ON_ERROR_STOP on
-- Run only against an empty disposable PostgreSQL instance.
\ir billing-bl-acceptance.pg.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-bdf-issue.sql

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
 v_draft:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 v_too_much:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,
   jsonb_set(v_input,'{lines,0,quantity}','"0.6"'))->>'id')::uuid;
 BEGIN
  PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_too_much,1,v_allocations);
  RAISE EXCEPTION 'BDF issued beyond accepted balance';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'BDF_EXCEEDS_BL_AVAILABILITY' THEN RAISE; END IF;
 END;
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
