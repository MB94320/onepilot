\set ON_ERROR_STOP on
-- Reuse the canonical object-authority fixture. The managed server calls are
-- compiled against the actual p6one_authorize body supplied by the runner.
\ir finance-billing-object-scope.test.pg.sql

GRANT USAGE ON SCHEMA p6one_billing_drafts TO authenticated;
CREATE SCHEMA p6one_finance_period;
CREATE FUNCTION p6one_finance_period.scope_allowed(org uuid,submodule text,action text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.is_organization_member(org) AND submodule='finance.billing' AND action='view'
   AND current_setting('p6one.test_finance_view',true)='yes'
$$;
CREATE OR REPLACE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql STABLE
 AS $$ SELECT CASE WHEN public.is_organization_member(org) THEN 'manager' END $$;
CREATE FUNCTION p6one_billing_drafts.billing_temporary_grant_active(uuid) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT coalesce(current_setting('p6one.test_temporary',true)='yes',false) $$;
CREATE TABLE public.finance_billing_document_drafts (id uuid PRIMARY KEY,organization_id uuid,created_by uuid);
CREATE TABLE p6one_billing_drafts.issued_references (
 organization_id uuid,draft_id uuid UNIQUE REFERENCES public.finance_billing_document_drafts(id),document_type text,
 reference text,issued_at timestamptz,draft_version integer,PRIMARY KEY (organization_id,reference));
CREATE TABLE p6one_billing_drafts.issued_snapshots (
 organization_id uuid,reference text,snapshot jsonb,PRIMARY KEY (organization_id,reference),
 FOREIGN KEY (organization_id,reference) REFERENCES p6one_billing_drafts.issued_references(organization_id,reference));
ALTER TABLE public.finance_billing_document_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_billing_drafts.issued_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_billing_drafts.issued_snapshots ENABLE ROW LEVEL SECURITY;
-- The V5.1 Founder branch is exercised separately against its actual canonical SQL.
CREATE FUNCTION p6one_billing_drafts.is_founder_tenant_mode(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION p6one_billing_drafts.billing_action_allowed(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION p6one_billing_drafts.billing_objects_allowed(uuid,uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION p6one_billing_drafts.founder_decision(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
\ir finance-billing-supervision-register.sql

SET p6one.test_actor='10000000-0000-0000-0000-000000000011';
SET p6one.test_aal2='yes';
SET p6one.test_finance_view='yes';
SET p6one.test_customer_read='yes';
DO $qualification$
DECLARE
 v_actor uuid:=auth.uid();
 v_author uuid:='10000000-0000-0000-0000-000000000012';
 v_tenant uuid:='10000000-0000-0000-0000-000000000001';
 v_other uuid:='10000000-0000-0000-0000-000000000002';
 v_client uuid:='10000000-0000-0000-0000-000000000021';
 v_project uuid:='10000000-0000-0000-0000-000000000071';
 v_hidden_project uuid:='10000000-0000-0000-0000-000000000072';
 v_order uuid:='10000000-0000-0000-0000-000000000081';
 v_plan uuid:='10000000-0000-0000-0000-000000000051';
 v_doc uuid:='10000000-0000-0000-0000-000000000091';
 v_hidden_doc uuid:='10000000-0000-0000-0000-000000000092';
 v_bdf uuid:='10000000-0000-0000-0000-000000000093';
 v_no_document_grant uuid:='10000000-0000-0000-0000-000000000094';
 v_page jsonb;
 v_start timestamptz:=statement_timestamp()-interval '1 minute';
BEGIN
 INSERT INTO public.platform_subscriptions VALUES (v_tenant,v_plan,true,'active');
 INSERT INTO public.canonical_plan_entitlements
  SELECT v_plan,'module.'||m,true FROM unnest(ARRAY['finance','commerce','projects']) AS m;
 INSERT INTO public.canonical_role_permissions
  SELECT 'manager',m,'READ' FROM unnest(ARRAY['finance','commerce','projects']) AS m;
 INSERT INTO public.external_organizations VALUES (v_client,v_tenant,ARRAY['client']);
 INSERT INTO public.project_projects
  SELECT project.id,v_tenant,jsonb_build_object('third_party_id',v_client) FROM unnest(ARRAY[v_project,v_hidden_project]) project(id);
 INSERT INTO public.commercial_documents VALUES (v_order,v_tenant,v_client,'order');
 INSERT INTO public.finance_billing_document_drafts
  SELECT docs.id,v_tenant,v_author FROM unnest(ARRAY[v_doc,v_hidden_doc,v_bdf,v_no_document_grant]) docs(id);
 INSERT INTO p6one_billing_drafts.issued_references VALUES
   (v_tenant,v_doc,'bl','BL-2026-001',v_start-interval '2 hours',1),
   (v_tenant,v_hidden_doc,'bl','BL-2026-002',v_start-interval '1 hour',1),
   (v_tenant,v_bdf,'bdf','BFA-2026-001',v_start,1),
   (v_tenant,v_no_document_grant,'bl','BL-2026-003',v_start,1);
 INSERT INTO p6one_billing_drafts.issued_snapshots
   SELECT v_tenant,receipt.reference,jsonb_build_object('clientId',v_client,'currency','EUR',
     'observations','Private note ignored','customerName','Private label ignored',
     'lines',jsonb_build_array(jsonb_build_object('projectId',CASE WHEN receipt.draft_id=v_hidden_doc
         THEN v_hidden_project ELSE v_project END,'orderId',v_order,'totalCents',10000)))
   FROM p6one_billing_drafts.issued_references receipt;
 INSERT INTO public.canonical_access_grants VALUES
   (v_tenant,v_actor,'projects','READ','project',NULL,'allow',v_start,NULL,NULL),
   (v_tenant,v_actor,'commerce','READ','contract',NULL,'allow',v_start,NULL,NULL),
   (v_tenant,v_actor,'finance','READ','document',NULL,'allow',v_start,NULL,NULL),
   (v_tenant,v_actor,'finance','READ','client',v_client,'allow',v_start,NULL,NULL),
   (v_tenant,v_actor,'finance','READ','project',v_project,'allow',v_start,NULL,NULL),
   (v_tenant,v_actor,'finance','READ','contract',v_order,'allow',v_start,NULL,NULL);
 SET LOCAL ROLE authenticated;
 IF jsonb_array_length(public.p6one_billing_document_supervision_register(v_tenant,'bl')->'rows')<>0
 THEN RAISE EXCEPTION 'A wildcard document grant disclosed other authors'; END IF;
 RESET ROLE;
 INSERT INTO public.canonical_access_grants
   SELECT v_tenant,v_actor,'finance','READ','document',docs.id,'allow',v_start,NULL,NULL
   FROM unnest(ARRAY[v_doc,v_hidden_doc,v_bdf]) docs(id);
 SET LOCAL ROLE authenticated;
 v_page:=public.p6one_billing_document_supervision_register(v_tenant,'bl',NULL,1);
 IF jsonb_array_length(v_page->'rows')<>1 OR v_page#>>'{rows,0,id}' IS DISTINCT FROM v_doc::text
    OR v_page#>>'{rows,0,totalCents}' IS DISTINCT FROM '10000' OR v_page->>'nextCursor' IS NOT NULL
    OR v_page#>'{rows,0,observations}' IS NOT NULL OR v_page#>'{rows,0,customerName}' IS NOT NULL
    OR public.p6one_billing_document_supervision_register(v_tenant,'bdf')#>>'{rows,0,id}' IS DISTINCT FROM v_bdf::text
 THEN RAISE EXCEPTION 'Exact multi-author document or safe projection failed: %',v_page; END IF;
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_tenant,'bl',v_hidden_doc);
   RAISE EXCEPTION 'Unauthorized cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_other,'bl');
   RAISE EXCEPTION 'Foreign organization accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_finance_view','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_tenant,'bl');
   RAISE EXCEPTION 'Canonical submodule denial ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_finance_view','yes',true);
 PERFORM set_config('p6one.test_aal2','no',true);
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_tenant,'bl');
   RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_aal2','yes',true);
 PERFORM set_config('p6one.test_superadmin','yes',true);
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_tenant,'bl');
   RAISE EXCEPTION 'Platform actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_superadmin','no',true);
 PERFORM set_config('p6one.test_temporary','yes',true);
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_tenant,'bl');
   RAISE EXCEPTION 'Temporary recipe delegation accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('p6one.test_temporary','no',true);
 RESET ROLE;

 UPDATE public.canonical_access_grants SET ends_at=v_start+interval '1 second'
 WHERE organization_id=v_tenant AND user_id=v_actor AND module_key='finance'
   AND permission_key='READ' AND scope_key='document' AND scope_id=v_doc;
 SET LOCAL ROLE authenticated;
 IF jsonb_array_length(public.p6one_billing_document_supervision_register(v_tenant,'bl')->'rows')<>0
 THEN RAISE EXCEPTION 'Expired exact document grant accepted'; END IF;
 RESET ROLE;
 UPDATE public.canonical_access_grants SET ends_at=NULL
 WHERE organization_id=v_tenant AND user_id=v_actor AND module_key='finance'
   AND permission_key='READ' AND scope_key='document' AND scope_id=v_doc;
 INSERT INTO public.canonical_access_grants VALUES
   (v_tenant,v_actor,'finance','READ','document',v_doc,'deny',v_start,NULL,NULL);
 SET LOCAL ROLE authenticated;
 IF jsonb_array_length(public.p6one_billing_document_supervision_register(v_tenant,'bl')->'rows')<>0
 THEN RAISE EXCEPTION 'Explicit document deny overridden'; END IF;
 RESET ROLE;
 DELETE FROM public.canonical_access_grants
 WHERE organization_id=v_tenant AND user_id=v_actor AND module_key='finance'
   AND permission_key='READ' AND scope_key='document' AND scope_id=v_doc AND effect='deny';

 INSERT INTO public.canonical_access_grants VALUES
   (v_tenant,v_actor,'finance','READ','project',v_hidden_project,'allow',v_start,NULL,NULL);
 SET LOCAL ROLE authenticated;
 v_page:=public.p6one_billing_document_supervision_register(v_tenant,'bl',NULL,1);
 IF v_page->>'nextCursor' IS DISTINCT FROM v_hidden_doc::text
   OR public.p6one_billing_document_supervision_register(v_tenant,'bl',v_hidden_doc,1)#>>'{rows,0,id}' IS DISTINCT FROM v_doc::text
 THEN RAISE EXCEPTION 'Page continuation failed'; END IF;
 RESET ROLE;
 INSERT INTO public.canonical_access_grants VALUES
   (v_tenant,v_actor,'finance','READ','project',NULL,'deny',v_start,NULL,NULL);
 SET LOCAL ROLE authenticated;
 IF jsonb_array_length(public.p6one_billing_document_supervision_register(v_tenant,'bl')->'rows')<>0
    OR has_function_privilege('anon','public.p6one_billing_document_supervision_register(uuid,text,uuid,integer)','EXECUTE')
    OR has_function_privilege('service_role','p6one_billing_drafts.read_supervision_register(uuid,text,uuid,integer)','EXECUTE')
    OR has_table_privilege('authenticated','p6one_billing_drafts.issued_snapshots','SELECT')
 THEN RAISE EXCEPTION 'Object denial or least privilege failed'; END IF;
 RESET ROLE;
 RAISE NOTICE 'PASS exact manager cross-author BL/BdF, AAL2, tenant, Founder denial, temporary delegation, projection and cursor';
END
$qualification$;

\ir finance-billing-supervision-register-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_billing_document_supervision_register(uuid,text,uuid,integer)') IS NOT NULL
    OR (SELECT count(*) FROM p6one_billing_drafts.issued_snapshots)<>4
    OR (SELECT count(*) FROM public.canonical_access_grants)<>11
 THEN RAISE EXCEPTION 'Rollback did not preserve data and prior grants'; END IF;
 RAISE NOTICE 'PASS supervision rollback retains canonical source rows and existing grants';
END
$rollback$;
