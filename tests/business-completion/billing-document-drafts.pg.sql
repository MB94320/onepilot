\set ON_ERROR_STOP on
-- Run only against an empty, disposable local PostgreSQL database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_finance_period;
CREATE SCHEMA p6one_session_read;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT nullif(current_setting('p6one.test_actor',true),'')::uuid $$;
CREATE FUNCTION p6one_session_read.require_active(required_aal2 boolean) RETURNS void LANGUAGE plpgsql
 AS $$ BEGIN
   IF required_aal2 AND current_setting('p6one.test_aal2',true) IS DISTINCT FROM 'yes' THEN
     RAISE EXCEPTION 'AAL2 required' USING ERRCODE='42501';
   END IF;
 END $$;
CREATE FUNCTION public.is_organization_member(org uuid) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT org='10000000-0000-0000-0000-000000000001'::uuid $$;
CREATE FUNCTION public.p6one_authorize(org uuid, module text, permission text, scope text DEFAULT null, target uuid DEFAULT null)
 RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.is_organization_member(org) $$;
CREATE FUNCTION p6one_finance_period.scope_allowed(org uuid, scope text, cmd text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT scope='finance.billing' AND cmd IN ('create','edit') AND public.is_organization_member(org)
   AND current_setting('p6one.test_exact_scope',true)='yes' $$;

CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.organizations(id uuid PRIMARY KEY);
CREATE TABLE public.external_organizations(id uuid PRIMARY KEY,organization_id uuid NOT NULL);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid NOT NULL,
 archived_at timestamptz,currency text,source_snapshot jsonb);
CREATE TABLE public.project_deliverables(id uuid PRIMARY KEY,organization_id uuid NOT NULL,project_id uuid NOT NULL,archived_at timestamptz);
CREATE TABLE public.commercial_documents(id uuid PRIMARY KEY,organization_id uuid NOT NULL,
 third_party_id uuid NOT NULL,document_type text,reference text,status text);
CREATE TABLE p6one_delivery.costing_versions(id uuid PRIMARY KEY,organization_id uuid NOT NULL,currency text);
CREATE TABLE p6one_delivery.order_versions(id uuid PRIMARY KEY,organization_id uuid NOT NULL,
 order_id uuid,costing_version_id uuid,lines jsonb,status text,version integer);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,
 target_type text,target_id uuid,result text,metadata jsonb);

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-document-drafts.sql

BEGIN;
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000011'),('10000000-0000-0000-0000-000000000012');
INSERT INTO public.organizations VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
INSERT INTO public.external_organizations VALUES
 ('10000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000001'),
 ('10000000-0000-0000-0000-000000000022','10000000-0000-0000-0000-000000000002');
INSERT INTO public.commercial_documents VALUES
 ('10000000-0000-0000-0000-000000000031','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000021','order','ORDER-A','ACTIVE'),
 ('10000000-0000-0000-0000-000000000032','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000021','order','ORDER-B','ACTIVE');
INSERT INTO p6one_delivery.costing_versions VALUES
 ('10000000-0000-0000-0000-000000000041','10000000-0000-0000-0000-000000000001','EUR');
INSERT INTO p6one_delivery.order_versions VALUES
 ('10000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000031','10000000-0000-0000-0000-000000000041','[{"id":"10000000-0000-0000-0000-000000000061","lot":"A"}]','PUBLISHED',1),
 ('10000000-0000-0000-0000-000000000052','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000032','10000000-0000-0000-0000-000000000041','[{"id":"10000000-0000-0000-0000-000000000062","lot":"B"}]','PUBLISHED',1);

SET LOCAL ROLE authenticated;
SET LOCAL p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET LOCAL p6one.test_aal2='yes';
SET LOCAL p6one.test_exact_scope='yes';
DO $test$
DECLARE
 v_tenant uuid := '10000000-0000-0000-0000-000000000001';
 v_other uuid := '10000000-0000-0000-0000-000000000002';
 v_input jsonb := '{
  "kind":"bl","clientId":"10000000-0000-0000-0000-000000000021","currency":"EUR",
  "lines":[
   {"description":"Lot A","orderId":"10000000-0000-0000-0000-000000000031","orderLineId":"10000000-0000-0000-0000-000000000061","lotLabel":"A","quantity":"30","unit":"percent","unitPriceExcludingTax":"100000"},
   {"description":"Lot B","orderId":"10000000-0000-0000-0000-000000000032","lotLabel":"B","quantity":"4","unit":"day","unitPriceExcludingTax":"250.50"},
   {"description":"Prestation autonome","quantity":"2,5","unit":"hour","unitPriceExcludingTax":"0,335"}
  ]}';
 v_receipt jsonb;
 v_read jsonb;
 v_id uuid;
BEGIN
 v_receipt := public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input);
 v_id := (v_receipt->>'id')::uuid;
 v_read := public.p6one_billing_document_draft_get(v_tenant,v_id);
 IF (v_read#>>'{lines,0,totalCents}')::integer IS DISTINCT FROM 3000000
    OR (v_read#>>'{lines,1,totalCents}')::integer IS DISTINCT FROM 100200
    OR (v_read#>>'{lines,2,totalCents}')::integer IS DISTINCT FROM 84
    OR v_read#>>'{lines,0,lotLabel}' IS DISTINCT FROM 'A'
    OR v_read#>>'{lines,2,deliverableId}' IS NOT NULL THEN
   RAISE EXCEPTION 'unexpected cents, lot or optional deliverable';
 END IF;
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,1,jsonb_set(v_input,'{lines,0,lotLabel}','"B"'));
   RAISE EXCEPTION 'order lot mismatch accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 v_read := public.p6one_billing_document_draft_get(v_tenant,v_id);
 IF (v_read->>'version')::integer IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'failed edit did not roll back'; END IF;
 v_receipt := public.p6one_billing_document_draft_save(v_tenant,v_id,1,v_input);
 IF (v_receipt->>'version')::integer IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'version not increased'; END IF;
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,v_id,1,v_input);
   RAISE EXCEPTION 'stale version accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_other,v_id);
   RAISE EXCEPTION 'cross-tenant read accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   PERFORM count(*) FROM public.finance_billing_document_drafts;
   RAISE EXCEPTION 'raw table read accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,v_id);
   RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_exact_scope','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input);
   RAISE EXCEPTION 'missing exact grant accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('p6one.test_exact_scope','yes',true);
 PERFORM set_config('p6one.test_actor','10000000-0000-0000-0000-000000000012',true);
 BEGIN
   PERFORM public.p6one_billing_document_draft_get(v_tenant,v_id);
   RAISE EXCEPTION 'another author read accepted';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
END
$test$;
ROLLBACK;
