\set ON_ERROR_STOP on
-- Run only against an empty, disposable local PostgreSQL database.
\ir ../../../../tests/business-completion/billing-document-issue.pg.sql
\ir finance-billing-document-register.sql

BEGIN;
CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid, module text, permission text, scope text DEFAULT null, target uuid DEFAULT null)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(org)
   AND NOT (module='projects' AND coalesce(target::text=current_setting('p6one.test_denied_project',true),false))
 $$;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000012');
INSERT INTO public.organizations VALUES ('10000000-0000-0000-0000-000000000002');
INSERT INTO public.project_projects (id,organization_id,currency,source_snapshot,code)
VALUES ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR','{}','PRJ-2026-001');
INSERT INTO public.finance_billing_document_drafts(id,organization_id,kind,client_id,currency,created_by,created_at)
VALUES
 ('10000000-0000-0000-0000-000000000092','10000000-0000-0000-0000-000000000001','bl',
   '10000000-0000-0000-0000-000000000021','EUR','10000000-0000-0000-0000-000000000012',now()),
 ('10000000-0000-0000-0000-000000000093','10000000-0000-0000-0000-000000000001','bl',
   '10000000-0000-0000-0000-000000000021','EUR','10000000-0000-0000-0000-000000000011',now()-interval '10 days'),
 ('10000000-0000-0000-0000-000000000094','10000000-0000-0000-0000-000000000001','bdf',
   '10000000-0000-0000-0000-000000000021','EUR','10000000-0000-0000-0000-000000000011',now()),
 ('10000000-0000-0000-0000-000000000095','10000000-0000-0000-0000-000000000001','bl',
   '10000000-0000-0000-0000-000000000021','EUR','10000000-0000-0000-0000-000000000011',now()+interval '1 minute');
INSERT INTO public.finance_billing_document_draft_lines
 (organization_id,draft_id,line_number,description,quantity,unit,unit_price_excluding_tax,project_id)
VALUES
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000093',1,'Two days',2,'day',100,NULL),
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000093',2,'One hour',1,'hour',50,NULL),
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000094',1,'Billing request',1,'fixed',850,NULL),
 ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000095',1,'Restricted project',1,'fixed',850,'10000000-0000-0000-0000-000000000071');

SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
SET LOCAL p6one.test_customer_read='yes';
DO $test$
DECLARE
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_foreign uuid:='10000000-0000-0000-0000-000000000002';
 v_issued uuid:='10000000-0000-0000-0000-000000000091';
 v_peer uuid:='10000000-0000-0000-0000-000000000092';
 v_draft uuid:='10000000-0000-0000-0000-000000000093';
 v_request uuid:='10000000-0000-0000-0000-000000000094';
 v_denied uuid:='10000000-0000-0000-0000-000000000095';
 v_actual jsonb;
 v_issue jsonb;
BEGIN
 v_issue:=public.p6one_billing_document_issue_bl(v_tenant,v_issued,1);
 PERFORM set_config('p6one.test_denied_project','10000000-0000-0000-0000-000000000071',true);
 BEGIN
  PERFORM public.p6one_billing_document_draft_get(v_tenant,v_denied);
  RAISE EXCEPTION 'Fixture did not restrict the exact draft';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 v_actual:=public.p6one_billing_document_register(v_tenant,'bl',NULL,1);
 IF jsonb_array_length(v_actual->'rows')<>1 OR v_actual#>>'{rows,0,id}' IS DISTINCT FROM v_issued::text
    OR v_actual#>>'{rows,0,status}' IS DISTINCT FROM 'issued'
    OR v_actual#>>'{rows,0,reference}' IS DISTINCT FROM v_issue->>'reference'
    OR v_actual#>>'{rows,0,issuedAt}' IS DISTINCT FROM v_issue->>'issuedAt'
    OR v_actual->>'nextCursor' IS DISTINCT FROM v_issued::text
 THEN RAISE EXCEPTION 'Issued row or continuation not proven %',v_actual; END IF;
 v_actual:=public.p6one_billing_document_register(v_tenant,'bl',v_issued,1);
 IF jsonb_array_length(v_actual->'rows')<>1 OR v_actual#>>'{rows,0,id}' IS DISTINCT FROM v_draft::text
    OR v_actual#>>'{rows,0,status}' IS DISTINCT FROM 'draft'
    OR jsonb_array_length(v_actual#>'{rows,0,lines}')<>2
    OR v_actual#>>'{rows,0,totalCents}' IS DISTINCT FROM '25000'
    OR v_actual->>'nextCursor' IS NOT NULL
 THEN RAISE EXCEPTION 'Draft expansion, totals or final page not proven %',v_actual; END IF;
 v_actual:=public.p6one_billing_document_register(v_tenant,'bdf');
 IF jsonb_array_length(v_actual->'rows')<>1 OR v_actual#>>'{rows,0,id}' IS DISTINCT FROM v_request::text
    OR v_actual#>>'{rows,0,status}' IS DISTINCT FROM 'unavailable'
    OR v_actual#>>'{rows,0,reference}' IS NOT NULL
 THEN RAISE EXCEPTION 'BdF kind or honest missing issuance state not proven %',v_actual; END IF;
 BEGIN
  PERFORM public.p6one_billing_document_register(v_tenant,'bl',v_peer);
  RAISE EXCEPTION 'Other user cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_register(v_tenant,'bl',v_denied);
  RAISE EXCEPTION 'Denied project cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_register(v_tenant,'bl',v_request);
  RAISE EXCEPTION 'Wrong document kind cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_register(v_tenant,'bl',NULL,51);
  RAISE EXCEPTION 'Page size limit not enforced';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_register(v_foreign,'bl');
  RAISE EXCEPTION 'Foreign organisation read accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_exact_scope','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_register(v_tenant,'bl');
  RAISE EXCEPTION 'Missing billing scope accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_register(v_tenant,'bl');
  RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('anon','public.p6one_billing_document_register(uuid,text,uuid,integer)','EXECUTE')
    OR has_function_privilege('service_role','p6one_billing_drafts.read_register(uuid,text,uuid,integer)','EXECUTE')
    OR has_table_privilege('authenticated','public.finance_billing_document_drafts','SELECT')
 THEN RAISE EXCEPTION 'Excess privilege on register surface'; END IF;
 RAISE NOTICE 'PASS direct exact-read parity, BL/BdF separation, issued state, bounded cursor, totals, tenant and AAL2';
END
$test$;
ROLLBACK;

\ir finance-billing-document-register-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('public.p6one_billing_document_register(uuid,text,uuid,integer)') IS NOT NULL
    OR to_regclass('public.p6one_billing_drafts_register_seek') IS NOT NULL
    OR (SELECT count(*) FROM public.finance_billing_document_drafts)<>1
 THEN RAISE EXCEPTION 'Rollback changed existing data or left new surface'; END IF;
 RAISE NOTICE 'PASS register rollback preserves the canonical draft';
END
$proof$;
