\set ON_ERROR_STOP on
-- Run after the isolated billing chain. Reuse the canonical fixture's exact baseline definitions.
DROP FUNCTION p6one_session_read.require_active(boolean);
DROP FUNCTION public.current_organization_role(uuid);
DROP FUNCTION public.p6one_authorize(uuid,text,text,text,uuid);
DROP FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid);
DROP FUNCTION p6one_finance_period.scope_allowed(uuid,text,text);
CREATE SCHEMA p6one_commercial;
CREATE SCHEMA p6one_verified_tenant_admin;
GRANT USAGE ON SCHEMA auth,p6one_commercial TO authenticated;
ALTER TABLE auth.users ADD COLUMN deleted_at timestamptz, ADD COLUMN banned_until timestamptz;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('iss',current_setting('fixture.iss',true),
  'session_id',current_setting('fixture.session',true),'aal',current_setting('fixture.aal',true),
  'role','authenticated')
$$;
CREATE TABLE public.project_work_packages(id uuid,organization_id uuid);
CREATE TABLE public.commercial_opportunities(LIKE public.project_work_packages);
CREATE TABLE public.project_risks(LIKE public.project_work_packages);
CREATE TABLE public.project_audits(LIKE public.project_work_packages);
CREATE TABLE public.project_actions(LIKE public.project_work_packages);
\ir billing-canonical-authority.fixture.sql
CREATE OR REPLACE FUNCTION public.is_organization_member(org uuid) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT public.current_organization_role(org) IS NOT NULL $$;

INSERT INTO public.external_organizations(id,organization_id,legal_name,roles) VALUES
 ('50000000-0000-4000-8000-000000000022','d3600000-0000-4000-8002-000000000000','Client synthÃ©tique V5.1',ARRAY['client']);
INSERT INTO public.project_projects(id,organization_id,currency,source_snapshot,code)
VALUES ('50000000-0000-4000-8000-000000000072','d3600000-0000-4000-8002-000000000000','EUR',
 '{"third_party_id":"50000000-0000-4000-8000-000000000022"}','SYNTH-V51');
\ir ../../docs/p6one-v18/candidates/founder-v51-canonical-authority.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-tenant-mode.sql

BEGIN;
SET LOCAL p6one.test_actor='20000000-0000-4000-8000-000000000001';
SET LOCAL p6one.test_customer_read='yes';
SET LOCAL fixture.iss='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000001';
SET LOCAL fixture.aal='aal2';
SET LOCAL ROLE authenticated;
DO $proof$
DECLARE
 v_tenant uuid:='d3600000-0000-4000-8002-000000000000';
 v_other uuid:='d3600000-0000-4000-8003-000000000000';
 v_client uuid:='50000000-0000-4000-8000-000000000022';
 v_project uuid:='50000000-0000-4000-8000-000000000072';
 v_input jsonb:='{"kind":"bl","clientId":"50000000-0000-4000-8000-000000000022","currency":"EUR","lineProjectsVersion":1,"lines":[{"projectId":"50000000-0000-4000-8000-000000000072","description":"BL synthÃ©tique canonique V5.1","quantity":"1","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_bl uuid;
BEGIN
 IF public.current_organization_role(v_tenant) IS DISTINCT FROM 'tenant_admin'
 THEN RAISE EXCEPTION 'Missing actual canonical admin source'; END IF;
 v_bl:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 IF public.p6one_billing_document_draft_get(v_tenant,v_bl)#>>'{lines,0,projectId}' IS DISTINCT FROM v_project::text
    OR public.p6one_billing_document_bl_issue_state(v_tenant,v_bl)->>'canIssue' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Canonical role did not enable the related BL'; END IF;
 PERFORM public.p6one_billing_document_issue_bl(v_tenant,v_bl,1);
 IF public.p6one_billing_document_bl_snapshot(v_tenant,v_bl) IS NULL
 THEN RAISE EXCEPTION 'Canonical role did not enable the PDF snapshot'; END IF;
 IF public.p6one_authorization_decision(v_other,'finance','READ','document',v_bl)->'allowed' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Canonical resolver did not deny other tenant document'; END IF;
END
$proof$;
RESET ROLE;
-- Synthetic GED object bound to the exact issued BL. This is a local fixture.
INSERT INTO public.platform_document_catalog
 (id,organization_id,module_key,category,source_reference,status,file_format)
 SELECT '50000000-0000-4000-8000-000000000033',organization_id,'finance','bl_client_acceptance',draft_id::text,'approved','PDF'
 FROM p6one_billing_drafts.issued_references
 WHERE organization_id='d3600000-0000-4000-8002-000000000000' AND document_type='bl';
INSERT INTO public.document_versions(id,organization_id,document_id,version_number,metadata,status)
 SELECT '50000000-0000-4000-8000-000000000044',organization_id,id,1,
   jsonb_build_object('privateFileReference',format('storage://synthetic-private/%s/%s/%s/proof.pdf',
     organization_id,id,'50000000-0000-4000-8000-000000000044')),'ACTIVE'
 FROM public.platform_document_catalog WHERE id='50000000-0000-4000-8000-000000000033';
INSERT INTO storage.objects(bucket_id,name,version,metadata)
 SELECT 'synthetic-private',substring(metadata->>'privateFileReference' FROM '^storage://[^/]+/(.+)$'),
   'fixture-v51',jsonb_build_object('mimetype','application/pdf','size',1000)
 FROM public.document_versions WHERE id='50000000-0000-4000-8000-000000000044';

SET LOCAL ROLE authenticated;
DO $partial$
DECLARE
 v_tenant uuid:='d3600000-0000-4000-8002-000000000000';
 v_bl text;
 v_bdf uuid;
 v_input jsonb:='{"kind":"bdf","clientId":"50000000-0000-4000-8000-000000000022","currency":"EUR","lineProjectsVersion":1,"lines":[{"projectId":"50000000-0000-4000-8000-000000000072","description":"BdF partiel synthétique","quantity":"0.4","unit":"day","unitPriceExcludingTax":"100"}]}';
 v_bound_lines jsonb;
 v_result jsonb;
 v_excess uuid;
BEGIN
 SELECT doc->>'reference' INTO STRICT v_bl
 FROM jsonb_array_elements(public.p6one_billing_document_register(v_tenant,'bl')->'rows') doc;
 v_bound_lines:=jsonb_build_array(jsonb_build_object('blReference',v_bl,'blLineNumber',1));
 IF public.p6one_billing_document_bl_availability(v_tenant,v_bl)->>'state' IS DISTINCT FROM 'awaiting_acceptance'
 THEN RAISE EXCEPTION 'Issued BL already available for allocation before acceptance'; END IF;
 v_result:=public.p6one_billing_document_attest_bl_acceptance(v_tenant,v_bl,
   '50000000-0000-4000-8000-000000000033','50000000-0000-4000-8000-000000000044',
   (statement_timestamp() AT TIME ZONE 'UTC')::date,'Signataire synthétique');
 IF v_result->>'proofKind' IS DISTINCT FROM 'client_document_attested'
    OR public.p6one_billing_document_bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '10000'
 THEN RAISE EXCEPTION 'Attested BL not available for partial billing'; END IF;
 v_bdf:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,v_input)->>'id')::uuid;
 v_result:=public.p6one_billing_document_issue_bdf(v_tenant,v_bdf,1,v_bound_lines);
 IF v_result->>'reference' !~ '^BFA-[0-9]{4}-[0-9]{3}$'
    OR v_result IS DISTINCT FROM public.p6one_billing_document_issue_bdf(v_tenant,v_bdf,1,v_bound_lines)
    OR public.p6one_billing_document_bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '6000'
    OR public.p6one_billing_document_bdf_snapshot(v_tenant,v_bdf) IS NULL
 THEN RAISE EXCEPTION 'Partial BdF or remaining balance inconsistent'; END IF;
 v_excess:=(public.p6one_billing_document_draft_save(v_tenant,NULL,NULL,
   jsonb_set(v_input,'{lines,0,quantity}','"0.7"'))->>'id')::uuid;
 BEGIN
   PERFORM public.p6one_billing_document_issue_bdf(v_tenant,v_excess,1,v_bound_lines);
   RAISE EXCEPTION 'Partial BdF allocation exceeded its remaining balance';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
   IF SQLERRM<>'BDF_EXCEEDS_BL_AVAILABILITY' THEN RAISE; END IF;
 END;
 IF public.p6one_billing_document_bl_availability(v_tenant,v_bl)#>>'{lines,0,remainingCents}' IS DISTINCT FROM '6000'
 THEN RAISE EXCEPTION 'Rejected allocation changed BL balance'; END IF;
 RAISE NOTICE 'PASS exact canonical authority coupled to BL acceptance, partial BdF, idempotent retry, snapshot and remaining balance';
END
$partial$;
RESET ROLE;
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,action_keys,submodule_keys,effect,status,starts_at)
 VALUES ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000001',
         'finance',ARRAY['export'],ARRAY['finance.billing'],'deny','active',statement_timestamp());
SET LOCAL ROLE authenticated;
DO $proof$
DECLARE
 v_tenant uuid:='d3600000-0000-4000-8002-000000000000';
 v_bl uuid;
BEGIN
 SELECT (doc->>'id')::uuid INTO STRICT v_bl
 FROM jsonb_array_elements(public.p6one_billing_document_register(v_tenant,'bl')->'rows') doc;
 BEGIN
   PERFORM public.p6one_billing_document_bl_snapshot(v_tenant,v_bl);
   RAISE EXCEPTION 'Actual scoped platform export veto was ignored';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS exact canonical authority coupled to billing draft, register, issued BL snapshot and scoped export veto';
END
$proof$;
ROLLBACK;

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-tenant-mode-rollback.sql
\ir ../../docs/p6one-v18/candidates/founder-v51-canonical-authority-rollback.sql
