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
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-object-scope.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-supervision-register.sql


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
RESET ROLE;
-- Use a second tenant-admin fixture to prove supervision reaches the first
-- author's issued summaries while canonical denials still hide their objects.
INSERT INTO public.platform_superadmins(user_id,status,starts_at)
 VALUES ('20000000-0000-4000-8000-000000000002','active',statement_timestamp());
UPDATE public.organization_members SET role='admin'
 WHERE organization_id='d3600000-0000-4000-8002-000000000000' AND user_id='20000000-0000-4000-8000-000000000002';
SET LOCAL p6one.test_actor='20000000-0000-4000-8000-000000000002';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $supervision$
DECLARE
 v_tenant uuid:='d3600000-0000-4000-8002-000000000000';
 v_bl jsonb;
BEGIN
 v_bl:=public.p6one_billing_document_supervision_register(v_tenant,'bl')->'rows'->0;
 IF v_bl->>'status' IS DISTINCT FROM 'issued'
    OR v_bl->>'totalCents' IS DISTINCT FROM '10000'
    OR v_bl?'lines' OR v_bl?'observations' OR v_bl?'createdAt'
    OR public.p6one_billing_document_supervision_register(v_tenant,'bdf')#>>'{rows,0,totalCents}' IS DISTINCT FROM '4000'
    OR jsonb_array_length(public.p6one_billing_document_register(v_tenant,'bl')->'rows')<>0
 THEN RAISE EXCEPTION 'Founder COPIL missing cross-author summaries or crossed author-register boundary'; END IF;
END
$supervision$;
RESET ROLE;
INSERT INTO public.canonical_access_grants
 SELECT organization_id,'20000000-0000-4000-8000-000000000002','finance','READ','document',draft_id,
   'deny',statement_timestamp(),NULL,NULL
 FROM p6one_billing_drafts.issued_references
 WHERE organization_id='d3600000-0000-4000-8002-000000000000' AND document_type='bl';
SET LOCAL ROLE authenticated;
DO $deny$
DECLARE
 v_tenant uuid:='d3600000-0000-4000-8002-000000000000';
BEGIN
 -- V5.1 treats an unqualified collection scope conservatively. Do not
 -- bypass a resolver denial at collection level to enable a sibling row.
 IF public.p6one_authorization_decision(v_tenant,'finance','READ','finance.billing',NULL)->>'source' IS DISTINCT FROM 'explicit_deny'
 THEN RAISE EXCEPTION 'Canonical submodule decision did not retain the document deny'; END IF;
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register(v_tenant,'bl');
   RAISE EXCEPTION 'Founder COPIL overrode canonical document deny at collection level';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register('d3600000-0000-4000-8003-000000000000','bl');
   RAISE EXCEPTION 'Founder COPIL ignored organization scope';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$deny$;
RESET ROLE;
DO $exact$
DECLARE
 v_tenant uuid:='d3600000-0000-4000-8002-000000000000';
 v_bl uuid;
 v_bdf uuid;
BEGIN
 SELECT draft_id INTO STRICT v_bl FROM p6one_billing_drafts.issued_references WHERE organization_id=v_tenant AND document_type='bl';
 SELECT draft_id INTO STRICT v_bdf FROM p6one_billing_drafts.issued_references WHERE organization_id=v_tenant AND document_type='bdf';
 IF public.p6one_authorization_decision(v_tenant,'finance','READ','finance.billing',v_bl)->>'source' IS DISTINCT FROM 'explicit_deny'
    OR public.p6one_authorization_decision(v_tenant,'finance','READ','finance.billing',v_bdf)->>'source' IS DISTINCT FROM 'founder_demo_tenant'
 THEN RAISE EXCEPTION 'Exact canonical document decisions not isolated'; END IF;
END
$exact$;
DELETE FROM public.canonical_access_grants
 WHERE organization_id='d3600000-0000-4000-8002-000000000000' AND user_id='20000000-0000-4000-8000-000000000002'
   AND module_key='finance' AND scope_key='document' AND effect='deny';
INSERT INTO public.canonical_access_grants
 VALUES ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002','finance','READ','client',
 '50000000-0000-4000-8000-000000000022','deny',statement_timestamp(),NULL,NULL);
SET LOCAL ROLE authenticated;
DO $deny$
BEGIN
 IF public.p6one_authorization_decision('d3600000-0000-4000-8002-000000000000','finance','READ','client',
  '50000000-0000-4000-8000-000000000022')->>'source' IS DISTINCT FROM 'explicit_deny'
 THEN RAISE EXCEPTION 'Canonical scope did not retain Finance client deny'; END IF;
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register('d3600000-0000-4000-8002-000000000000','bdf');
   RAISE EXCEPTION 'Founder COPIL ignored Finance client deny';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$deny$;
RESET ROLE;
DELETE FROM public.canonical_access_grants
 WHERE organization_id='d3600000-0000-4000-8002-000000000000' AND user_id='20000000-0000-4000-8000-000000000002'
   AND module_key='finance' AND scope_key='client' AND effect='deny';
INSERT INTO public.platform_access_grants(organization_id,user_id,module_key,action_keys,submodule_keys,effect,status,starts_at)
 VALUES ('d3600000-0000-4000-8002-000000000000','20000000-0000-4000-8000-000000000002',
         'finance',ARRAY['view'],ARRAY['finance.billing'],'deny','active',statement_timestamp());
SET LOCAL ROLE authenticated;
DO $deny$
BEGIN
 BEGIN
   PERFORM public.p6one_billing_document_supervision_register('d3600000-0000-4000-8002-000000000000','bdf');
   RAISE EXCEPTION 'Founder COPIL ignored finance.billing READ veto';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS Founder V5.1 cross-author COPIL BL/BdF, exact document and submodule denies, intertenant restriction, own register unchanged';
END
$deny$;
ROLLBACK;

\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-supervision-register-rollback.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-object-scope-rollback.sql
\ir ../../docs/p6one-v18/candidates/finance-billing-documents/finance-billing-tenant-mode-rollback.sql
\ir ../../docs/p6one-v18/candidates/founder-v51-canonical-authority-rollback.sql
