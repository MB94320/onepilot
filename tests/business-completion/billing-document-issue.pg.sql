\set ON_ERROR_STOP on
-- Run only against an empty, disposable local PostgreSQL database.
\ir billing-draft-line-projects.pg.sql

ALTER TABLE public.project_projects ADD COLUMN code text;
ALTER TABLE public.external_organizations ADD COLUMN legal_name text, ADD COLUMN roles text[];
CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE
 AS $$ SELECT 'tenant_owner'::text $$;
CREATE FUNCTION public.p6_commerce_party_visible(uuid,uuid,text[]) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT current_setting('p6one.test_customer_read',true)='yes' $$;
CREATE TABLE p6one_delivery.counters (
 organization_id uuid, entity_type text CONSTRAINT counters_entity_type_check CHECK(entity_type IN ('order','req')),
 year integer, counter integer, prefix text, padding integer,
 PRIMARY KEY (organization_id,entity_type,year)
);
CREATE TABLE p6one_delivery.number_policies (
 organization_id uuid, entity_type text, reset_policy text, prefix text, padding integer,
 PRIMARY KEY (organization_id,entity_type)
);
-- The runner loads the exact next_number body from the canonical migration.
\ir billing-number-allocator.fixture.sql
REVOKE ALL ON FUNCTION p6one_delivery.next_number(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-numbering.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-issue.sql

BEGIN;
CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid, module text, permission text, scope text DEFAULT null, target uuid DEFAULT null)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(org)
   AND (permission<>'APPROVE' OR current_setting('p6one.test_approval',true)='yes')
   AND (permission<>'EXPORT' OR current_setting('p6one.test_export',true)='yes') $$;
CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(org uuid, scope text, cmd text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT scope='finance.billing' AND cmd IN ('create','edit','export') AND public.is_organization_member(org)
   AND current_setting('p6one.test_exact_scope',true)='yes' $$;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000011'),('10000000-0000-0000-0000-000000000012');
INSERT INTO public.organizations VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
INSERT INTO public.external_organizations VALUES ('10000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000001','Client de recette',ARRAY['client']);
INSERT INTO public.project_projects (id,organization_id,currency,source_snapshot,code)
VALUES ('10000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000001','EUR','{"third_party_id":"10000000-0000-0000-0000-000000000021"}','PRJ-2026-001');

SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
DO $test$
DECLARE
 v_tenant uuid := '10000000-0000-0000-0000-000000000001';
 v_input jsonb := '{"kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR","lineProjectsVersion":1,"lines":[{"projectId":"10000000-0000-0000-0000-000000000071","description":"Deux jours","quantity":"2","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_id uuid;
 v_result jsonb;
BEGIN
 v_id := (public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 PERFORM set_config('p6one.test_approval','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_id,1);
  RAISE EXCEPTION 'Missing approval accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_approval','yes',true);
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_id,1);
  RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl('10000000-0000-0000-0000-000000000002',v_id,1);
  RAISE EXCEPTION 'Cross-tenant issuance accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_id,2);
  RAISE EXCEPTION 'Stale version accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('p6one.test_customer_read','no',true);
 IF public.p6one_billing_document_bl_issue_state(v_tenant,v_id)->>'canIssue' IS DISTINCT FROM 'false' THEN
   RAISE EXCEPTION 'Hidden Commerce customer allowed by issuance status';
 END IF;
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_id,1);
  RAISE EXCEPTION 'Hidden Commerce customer accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_customer_read','yes',true);
 IF public.p6one_billing_document_bl_issue_state(v_tenant,v_id)->>'canIssue' IS DISTINCT FROM 'true' THEN
   RAISE EXCEPTION 'Issuance capability missing';
 END IF;
 v_result := public.p6one_billing_document_issue_bl(v_tenant,v_id,1);
 IF public.p6one_billing_document_bl_issue_state(v_tenant,v_id)->>'reference' IS DISTINCT FROM v_result->>'reference' THEN
   RAISE EXCEPTION 'Persisted receipt not visible';
 END IF;
 IF v_result->>'reference' !~ '^BL-[0-9]{4}-001$' THEN RAISE EXCEPTION 'Wrong issued number %',v_result; END IF;
 PERFORM set_config('p6one.test_export','no',true);
 BEGIN
  PERFORM public.p6one_billing_document_bl_snapshot(v_tenant,v_id);
  RAISE EXCEPTION 'Missing export permission accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_export','yes',true);
 IF public.p6one_billing_document_bl_snapshot(v_tenant,v_id) #>> '{lines,0,totalCents}' IS DISTINCT FROM '20000' THEN
   RAISE EXCEPTION 'Frozen PDF totals unavailable';
 END IF;
 IF public.p6one_billing_document_issue_bl(v_tenant,v_id,1) IS DISTINCT FROM v_result THEN
  RAISE EXCEPTION 'Idempotence broken';
 END IF;
 BEGIN
  PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,1,v_input);
  RAISE EXCEPTION 'Issued draft editable by legacy RPC';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('p6one.test_actor','10000000-0000-0000-0000-000000000012',true);
 BEGIN
  PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_id,1);
  RAISE EXCEPTION 'Other user accessed reference';
 EXCEPTION WHEN no_data_found THEN NULL; END;
END
$test$;

RESET ROLE;
DO $proof$
DECLARE
 v_snapshot jsonb;
BEGIN
 SELECT snapshot INTO STRICT v_snapshot FROM p6one_billing_drafts.issued_snapshots;
 IF v_snapshot->>'customerName' IS DISTINCT FROM 'Client de recette'
    OR v_snapshot #>> '{lines,0,projectCode}' IS DISTINCT FROM 'PRJ-2026-001'
    OR v_snapshot #>> '{lines,0,totalCents}' IS DISTINCT FROM '20000'
    OR (SELECT counter FROM p6one_delivery.counters WHERE entity_type='bl') IS DISTINCT FROM 1
    OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='billing_draft.issue')<>1
    OR has_function_privilege('anon','public.p6one_billing_document_issue_bl(uuid,uuid,integer)','EXECUTE') THEN
   RAISE EXCEPTION 'Immutable snapshot, audit, number or ACL not verified';
 END IF;
 RAISE NOTICE 'PASS BL issuance, snapshot, idempotence, version, AAL2, approval, ACL, user and tenant isolation';
END
$proof$;
ROLLBACK;

-- Persistent only inside the disposable test container, for concurrent clients.
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000011');
INSERT INTO public.organizations VALUES ('10000000-0000-0000-0000-000000000001');
INSERT INTO public.external_organizations VALUES
 ('10000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000001','Client concurrence',ARRAY['client']);
INSERT INTO public.finance_billing_document_drafts(id,organization_id,kind,client_id,currency,created_by)
 VALUES ('10000000-0000-0000-0000-000000000091','10000000-0000-0000-0000-000000000001','bl',
   '10000000-0000-0000-0000-000000000021','EUR','10000000-0000-0000-0000-000000000011');
INSERT INTO public.finance_billing_document_draft_lines
 (organization_id,draft_id,line_number,description,quantity,unit,unit_price_excluding_tax)
 VALUES ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000091',1,'Vérification',1,'day',100);
