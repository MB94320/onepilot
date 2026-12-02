\set ON_ERROR_STOP on
-- Run only against the disposable fixture supplied by the isolated runner.
\ir demo-founder-foundation.fixture.sql
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true),'iss',current_setting('fixture.issuer',true),
     'role',current_setting('fixture.claim_role',true))
$$;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,slug text UNIQUE);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid);
CREATE TABLE public.external_organizations(id uuid PRIMARY KEY,organization_id uuid,roles text[]);
CREATE TABLE public.commercial_documents(id uuid PRIMARY KEY,organization_id uuid,document_type text);
CREATE TABLE public.finance_billing_document_drafts(id uuid PRIMARY KEY,organization_id uuid);
CREATE TABLE public.platform_access_grants (
 organization_id uuid,user_id uuid,employee_id uuid,module_key text,effect text,status text,
 archived_at timestamptz,suspended_at timestamptz,starts_at timestamptz,ends_at timestamptz,
 submodule_keys text[],action_keys text[]
);
CREATE SCHEMA p6one_finance_period;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT '10000000-0000-0000-0000-000000000033'::uuid $$;
CREATE FUNCTION p6one_finance_period.scope_allowed(uuid,text,text) RETURNS boolean LANGUAGE sql STABLE
 AS $$ SELECT current_setting('fixture.scope',true)='allow' $$;
\ir founder-demo-tenant-authority.sql

SET fixture.uid='10000000-0000-0000-0000-000000000011';
SET fixture.aal='aal2';
SET fixture.founder='yes';
SET fixture.session='active';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.claim_role='authenticated';
SET fixture.scope='allow';
DO $qualification$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid:=public.current_hr_employee_id(NULL);
 v_asteria uuid:='d3600000-0000-4000-8001-000000000000';
 v_nexa uuid:='d3600000-0000-4000-8002-000000000000';
 v_orion uuid:='d3600000-0000-4000-8003-000000000000';
 v_foreign uuid:='10000000-0000-0000-0000-000000000001';
 v_plan uuid:='10000000-0000-0000-0000-000000000051';
 v_doc uuid:='10000000-0000-0000-0000-000000000091';
 v_foreign_doc uuid:='10000000-0000-0000-0000-000000000092';
 v_seen jsonb;
BEGIN
 INSERT INTO public.organizations VALUES(v_asteria,'asteria-industries'),(v_nexa,'nexa-conseil'),
   (v_orion,'orion-freelance'),(v_foreign,'foreign');
 INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
   VALUES(v_asteria,v_actor,'owner','active',statement_timestamp()-interval '1 minute'),
   (v_nexa,v_actor,'admin','active',statement_timestamp()-interval '1 minute'),
   (v_orion,v_actor,'external','active',statement_timestamp()-interval '1 minute'),
   (v_foreign,v_actor,'owner','active',statement_timestamp()-interval '1 minute');
 INSERT INTO public.platform_plan_versions VALUES(v_plan,5);
 INSERT INTO public.platform_subscriptions SELECT o.id,v_plan,true,'active' FROM public.organizations o;
 INSERT INTO public.canonical_plan_entitlements VALUES(v_plan,'module.admin',true),
   (v_plan,'module.finance',true),(v_plan,'module.projects',false);
 INSERT INTO public.canonical_role_permissions
   SELECT role,permission.module,permission.action
   FROM unnest(ARRAY['tenant_owner','tenant_admin']) role
   CROSS JOIN (VALUES('admin','ADMIN'),('admin','READ'),('finance','READ'),('finance','WRITE'),('projects','READ')) permission(module,action);
 INSERT INTO public.finance_billing_document_drafts VALUES(v_doc,v_asteria),(v_foreign_doc,v_foreign);
 INSERT INTO public.canonical_access_grants
   SELECT v_asteria,v_actor,'finance','READ','document',id,'allow',statement_timestamp()-interval '1 minute',NULL,NULL
   FROM unnest(ARRAY[v_doc,v_foreign_doc]) id;

 SET LOCAL ROLE authenticated;
 v_seen:=public.p6one_demo_founder_tenant_context(v_asteria);
 IF v_seen->>'role' IS DISTINCT FROM 'tenant_owner'
   OR v_seen->>'authoritySource' IS DISTINCT FROM 'verified_tenant_membership'
   OR v_seen->'allowedModules' IS DISTINCT FROM '["admin","finance"]'::jsonb
   OR public.p6one_demo_founder_tenant_context(v_nexa)->>'role' IS DISTINCT FROM 'tenant_admin'
   OR public.p6one_demo_founder_tenant_context(v_orion) IS NOT NULL
   OR public.p6one_demo_founder_tenant_context(v_foreign) IS NOT NULL
   OR public.current_organization_role(v_asteria) IS DISTINCT FROM 'platform_founder'
 THEN RAISE EXCEPTION 'Verified tenant mode, plan, exact tenant or legacy platform authority failed'; END IF;
 IF public.p6one_demo_founder_tenant_decision(v_asteria,'finance','READ','finance.billing','document',v_doc)->'allowed'
   IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Legacy founder bypass accepted without existing exact submodule grant'; END IF;
 RESET ROLE;
 UPDATE public.organization_members SET role='owner' WHERE organization_id=v_orion AND user_id=v_actor;
 UPDATE public.organizations SET slug='nexa-mismatch' WHERE id=v_nexa;
 SET LOCAL ROLE authenticated;
 IF public.p6one_demo_founder_tenant_context(v_orion)->>'role' IS DISTINCT FROM 'tenant_owner'
   OR public.p6one_demo_founder_tenant_context(v_nexa) IS NOT NULL
 THEN RAISE EXCEPTION 'Third eligible DEMO tenant or exact slug binding failed'; END IF;
 RESET ROLE;
 UPDATE public.organizations SET slug='nexa-conseil' WHERE id=v_nexa;
 UPDATE public.organization_members SET role='external' WHERE organization_id=v_orion AND user_id=v_actor;
 INSERT INTO public.platform_access_grants VALUES(v_asteria,v_actor,NULL,'finance','allow','active',NULL,NULL,NULL,NULL,
   ARRAY['finance.billing'],ARRAY['view']);

 SET LOCAL ROLE authenticated;
 IF public.p6one_demo_founder_tenant_decision(v_asteria,'finance','READ','finance.billing','document',v_doc)->'allowed'
      IS DISTINCT FROM 'true'::jsonb
   OR public.p6one_demo_founder_tenant_decision(v_asteria,'finance','READ','finance.billing','document',v_foreign_doc)->'allowed'
      IS DISTINCT FROM 'false'::jsonb
   OR public.p6one_demo_founder_tenant_decision(v_asteria,'finance','WRITE')->'allowed' IS DISTINCT FROM 'false'::jsonb
   OR public.p6one_demo_founder_tenant_decision(v_asteria,'finance','APPROVE')->'allowed' IS DISTINCT FROM 'false'::jsonb
   OR has_function_privilege('authenticated','p6one_verified_tenant_admin.demo_founder_read_allowed(uuid,text,text,text,text,uuid)','EXECUTE')
   OR has_function_privilege('anon','public.p6one_demo_founder_tenant_context(uuid)','EXECUTE')
   OR has_function_privilege('service_role','public.p6one_demo_founder_tenant_decision(uuid,text,text,text,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Explicit read scope, no mutation or ACL failed'; END IF;
 PERFORM set_config('fixture.aal','aal1',true);
 IF public.p6one_demo_founder_tenant_context(v_asteria) IS NOT NULL THEN RAISE EXCEPTION 'AAL1 accepted'; END IF;
 PERFORM set_config('fixture.aal','aal2',true);
 PERFORM set_config('fixture.session','revoked',true);
 IF public.p6one_demo_founder_tenant_context(v_asteria) IS NOT NULL THEN RAISE EXCEPTION 'Revoked session accepted'; END IF;
 PERFORM set_config('fixture.session','active',true);
 PERFORM set_config('fixture.issuer','https://foreign.supabase.co/auth/v1',true);
 IF public.p6one_demo_founder_tenant_context(v_asteria) IS NOT NULL THEN RAISE EXCEPTION 'Foreign issuer accepted'; END IF;
 PERFORM set_config('fixture.issuer','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true);
 RESET ROLE;

 INSERT INTO public.canonical_access_grants
   VALUES (v_asteria,v_actor,'finance','READ','tenant',v_asteria,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
 SET LOCAL ROLE authenticated;
 IF public.p6one_demo_founder_tenant_context(v_asteria)->'allowedModules' IS DISTINCT FROM '["admin"]'::jsonb
   OR public.p6one_demo_founder_tenant_decision(v_asteria,'finance','READ','finance.billing','document',v_doc)->'allowed' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Tenant deny did not precede the object allow'; END IF;
 RESET ROLE;
 UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp() WHERE effect='deny';
 INSERT INTO public.platform_access_grants VALUES(v_asteria,NULL,v_employee,'finance','deny','active',NULL,NULL,NULL,NULL,
   ARRAY['finance.billing'],ARRAY['view']);
 SET LOCAL ROLE authenticated;
 IF public.p6one_demo_founder_tenant_decision(v_asteria,'finance','READ','finance.billing','document',v_doc)->'allowed'
        IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Employee-based submodule deny ignored'; END IF;
 RESET ROLE;
 RAISE NOTICE 'PASS issuer, three DEMO mappings, real Founder AAL2, plan, object READ, explicit submodule, denies, ACL and platform separation';
END
$qualification$;

\ir founder-demo-tenant-authority-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6one_demo_founder_tenant_context(uuid)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_verified_tenant_role(uuid)') IS NULL
   OR (SELECT count(*) FROM public.organization_members)<>4
   OR (SELECT count(*) FROM public.canonical_access_grants)<>3
 THEN RAISE EXCEPTION 'Rollback did not preserve the previous authority and rows'; END IF;
 RAISE NOTICE 'PASS rollback preserves attestation, memberships and grants';
END
$rollback$;
