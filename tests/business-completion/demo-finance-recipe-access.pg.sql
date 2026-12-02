\set ON_ERROR_STOP on
-- Run only against a disposable PostgreSQL database without remote access.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA p6one_session_read;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text NOT NULL);
CREATE TABLE auth.mfa_factors(user_id uuid,status text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $fixture$ SELECT nullif(current_setting('fixture.actor',true),'')::uuid $fixture$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS void LANGUAGE plpgsql
 AS $fixture$ BEGIN IF current_setting('fixture.aal2',true) IS DISTINCT FROM 'yes'
 THEN RAISE EXCEPTION 'AAL2_REQUIRED' USING ERRCODE='42501'; END IF; END $fixture$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
 AS $fixture$ SELECT auth.uid()='10000000-0000-0000-0000-000000000001'::uuid $fixture$;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,slug text);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text,
 starts_at timestamptz,ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid,code text,source_snapshot jsonb,archived_at timestamptz);
CREATE TABLE p6one_delivery.order_versions(id uuid PRIMARY KEY,organization_id uuid,order_id uuid,status text);
CREATE TABLE public.commercial_documents(id uuid PRIMARY KEY,organization_id uuid,document_type text,third_party_id uuid,status text);
CREATE TABLE public.platform_document_catalog(id uuid PRIMARY KEY,organization_id uuid,source_reference text,status text,archived_at timestamptz);
CREATE TABLE public.platform_access_grants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid,user_id uuid,module_key text,
 submodule_keys text[],action_keys text[],access_level text,starts_at timestamptz,ends_at timestamptz,
 granted_by uuid,justification text,status text DEFAULT 'active',suspended_at timestamptz,updated_at timestamptz);
CREATE TABLE public.canonical_access_grants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,user_id uuid,
 module_key text,permission_key text,scope_key text,scope_id uuid,effect text,starts_at timestamptz,ends_at timestamptz,
 reason text,created_by uuid,revoked_at timestamptz);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,
 result text,metadata jsonb);
\ir ../../docs/p6one-v18/candidates/demo-finance-recipe-access.sql

BEGIN;
SET LOCAL fixture.actor='10000000-0000-0000-0000-000000000001';
SET LOCAL fixture.aal2='yes';
DO $proof$
BEGIN
 BEGIN
  PERFORM public.p6_demo_finance_recipe_access('orion-owner',gen_random_uuid(),'activate');
  RAISE EXCEPTION 'Closed installation permitted activation';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'DEMO_FINANCE_ACTIVATION_WINDOW_ENDED' THEN RAISE; END IF;
 END;
END
$proof$;
UPDATE p6one_demo_finance_recipe.activation_window SET ends_at=statement_timestamp()+interval '1 minute';
DO $proof$
BEGIN
 BEGIN
  PERFORM public.p6_demo_finance_recipe_access('orion-owner',gen_random_uuid(),'activate');
  RAISE EXCEPTION 'Activation accepted without object guard';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'DEMO_FINANCE_RECIPE_WAITING_FOR_OBJECT_GUARDS' THEN RAISE; END IF;
 END;
END
$proof$;
CREATE SCHEMA p6one_billing_drafts;
-- Fixture contract only. The real guard is qualified in its own composed SQL test.
CREATE FUNCTION p6one_billing_drafts.billing_temporary_surface_closed() RETURNS boolean LANGUAGE sql AS 'SELECT true';
SET LOCAL fixture.aal2='no';
INSERT INTO auth.users VALUES
 ('10000000-0000-0000-0000-000000000001','fixture-founder@example.test'),
 ('10000000-0000-0000-0000-000000000002','orion-freelance.owner@demo360.example.test');
INSERT INTO auth.mfa_factors VALUES('10000000-0000-0000-0000-000000000002','verified');
INSERT INTO public.organizations VALUES('10000000-0000-0000-0000-000000000011','orion-freelance');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 VALUES('10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000002','owner','active');
INSERT INTO public.project_projects VALUES
 ('10000000-0000-0000-0000-000000000021','10000000-0000-0000-0000-000000000011','PRJ-2026-002',
  '{"order_version_id":"10000000-0000-0000-0000-000000000041","third_party_id":"10000000-0000-0000-0000-000000000051"}',NULL),
 ('10000000-0000-0000-0000-000000000022','10000000-0000-0000-0000-000000000011','PRJ-2026-003',
  '{"order_version_id":"10000000-0000-0000-0000-000000000042","third_party_id":"10000000-0000-0000-0000-000000000051"}',NULL);
INSERT INTO public.commercial_documents VALUES
 ('10000000-0000-0000-0000-000000000031','10000000-0000-0000-0000-000000000011','order','10000000-0000-0000-0000-000000000051','ACTIVE'),
 ('10000000-0000-0000-0000-000000000032','10000000-0000-0000-0000-000000000011','order','10000000-0000-0000-0000-000000000051','ACTIVE');
INSERT INTO p6one_delivery.order_versions VALUES
 ('10000000-0000-0000-0000-000000000041','10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000031','PUBLISHED'),
 ('10000000-0000-0000-0000-000000000042','10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000032','PUBLISHED');
INSERT INTO public.canonical_access_grants(id,organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES('10000000-0000-0000-0000-000000000061','10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000002',
  'projects','READ','project','10000000-0000-0000-0000-000000000021','deny',statement_timestamp());

SET LOCAL ROLE authenticated;
SET LOCAL fixture.actor='10000000-0000-0000-0000-000000000001';
DO $proof$
DECLARE id uuid := '10000000-0000-0000-0000-000000000071';
BEGIN
 BEGIN
  PERFORM public.p6_demo_finance_recipe_access('orion-owner',id,'activate');
  RAISE EXCEPTION 'AAL1 accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.aal2','yes',true);
 PERFORM set_config('fixture.actor','10000000-0000-0000-0000-000000000002',true);
 BEGIN
  PERFORM public.p6_demo_finance_recipe_access('orion-owner',id,'activate');
  RAISE EXCEPTION 'Self-grant accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','10000000-0000-0000-0000-000000000001',true);
 BEGIN
  PERFORM public.p6_demo_finance_recipe_access('production',id,'activate');
  RAISE EXCEPTION 'Unlisted target accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.p6_demo_finance_recipe_access('orion-owner',id,'activate');
 PERFORM public.p6_demo_finance_recipe_access('orion-owner',id,'activate');
 BEGIN
  PERFORM public.p6_demo_finance_recipe_access('orion-owner',gen_random_uuid(),'activate');
  RAISE EXCEPTION 'Second activation accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END
$proof$;
RESET ROLE;

DO $proof$
BEGIN
 IF (SELECT count(*) FROM public.platform_access_grants)<>1
 OR (SELECT ends_at-starts_at FROM public.platform_access_grants) IS DISTINCT FROM interval '2 hours'
 OR (SELECT count(*) FROM public.canonical_access_grants WHERE effect='allow')<>13
 OR EXISTS(SELECT FROM public.canonical_access_grants WHERE effect='allow' AND
   (permission_key NOT IN ('READ','WRITE') OR (permission_key='WRITE' AND module_key<>'finance') OR ends_at-starts_at<>interval '2 hours'))
 OR EXISTS(SELECT FROM public.platform_access_grants WHERE submodule_keys<>ARRAY['finance.billing'] OR 'approve'=ANY(action_keys))
 OR has_function_privilege('anon','public.p6_demo_finance_recipe_access(text,uuid,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Scoped expiry or ACL not verified';
 END IF;
END
$proof$;

SET LOCAL ROLE authenticated;
SELECT public.p6_demo_finance_recipe_access('orion-owner','10000000-0000-0000-0000-000000000071','revoke');
SELECT public.p6_demo_finance_recipe_access('orion-owner','10000000-0000-0000-0000-000000000071','revoke');
RESET ROLE;
DO $proof$
BEGIN
 IF EXISTS(SELECT FROM public.platform_access_grants WHERE status<>'suspended')
 OR EXISTS(SELECT FROM public.canonical_access_grants WHERE effect='allow' AND revoked_at IS NULL)
 OR EXISTS(SELECT FROM public.canonical_access_grants WHERE effect='deny' AND revoked_at IS NOT NULL)
 OR (SELECT count(*) FROM public.canonical_audit_events)<>2
 OR (SELECT role FROM public.organization_members) IS DISTINCT FROM 'owner' THEN
  RAISE EXCEPTION 'Targeted, audited revoke or role preservation failed';
 END IF;
 RAISE NOTICE 'PASS Finance recipe AAL2, named scope, one-use expiry, deny preservation, audit, targeted revoke';
END
$proof$;
ROLLBACK;
