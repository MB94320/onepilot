\set ON_ERROR_STOP on
-- Run only against an empty isolated PostgreSQL instance; extract the actual
-- feature_entitled definition from P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_commercial;
CREATE SCHEMA p6one_session_read;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $fixture$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $fixture$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE
 AS $fixture$ SELECT jsonb_build_object('aal',current_setting('fixture.aal',true)) $fixture$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE
 AS $fixture$ SELECT coalesce(current_setting('fixture.founder',true)='yes',false) $fixture$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE plpgsql
 AS $fixture$ BEGIN
  IF current_setting('fixture.session',true) IS DISTINCT FROM 'active' THEN
   RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
 END $fixture$;
REVOKE ALL ON FUNCTION p6one_session_read.require_active(boolean) FROM PUBLIC,authenticated;

CREATE TABLE auth.users (id uuid PRIMARY KEY,email text,created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,banned_until timestamptz,email_confirmed_at timestamptz,phone_confirmed_at timestamptz);
CREATE TABLE auth.mfa_factors (user_id uuid,status text);
CREATE TABLE public.organizations (id uuid PRIMARY KEY,name text);
CREATE TABLE public.profiles (id uuid PRIMARY KEY,full_name text);
CREATE TABLE public.organization_members (
 organization_id uuid, user_id uuid, role text,status text,starts_at timestamptz,
 ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz
);
CREATE TABLE public.platform_plan_versions(id uuid,version integer);
CREATE TABLE public.platform_subscriptions(organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_access_grants (
 organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz
);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,target_type text,result text,metadata jsonb);
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql
 AS $fixture$ SELECT CASE WHEN public.is_platform_superadmin() THEN 'platform_founder'
  WHEN EXISTS(SELECT FROM public.organization_members m WHERE m.user_id=auth.uid() AND m.organization_id=org
    AND m.role='owner' AND m.status='active') THEN 'tenant_owner' END $fixture$;
CREATE FUNCTION public.p6one_authorize(org uuid, module text, action text, scope text, scope_id uuid)
RETURNS boolean LANGUAGE sql AS $fixture$
 SELECT public.current_organization_role(org) IN ('tenant_owner','tenant_admin') AND module='admin' AND action='ADMIN'
 $fixture$;
CREATE FUNCTION public.p6_admin_sessions(p_scope text,p_tenant uuid DEFAULT NULL,p_offset integer DEFAULT 0)
RETURNS text LANGUAGE sql AS $fixture$ SELECT 'already present'::text $fixture$;
\ir feature-entitled.fixture.sql
\ir founder-tenant-admin-authority.sql
\ir admin-people-demo-tenant.sql

INSERT INTO public.platform_plan_versions VALUES ('30000000-0000-0000-0000-000000000001',3);
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',true,'active'),
 ('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES ('30000000-0000-0000-0000-000000000001','module.admin',true);
INSERT INTO public.canonical_role_permissions VALUES ('tenant_owner','admin','ADMIN');
INSERT INTO public.organizations VALUES
 ('10000000-0000-0000-0000-000000000001','Synthetic A'),
 ('10000000-0000-0000-0000-000000000002','Synthetic B');
INSERT INTO auth.users(id,email) VALUES
 ('20000000-0000-0000-0000-000000000001','owner@example.test'),
 ('20000000-0000-0000-0000-000000000002','shared@example.test'),
 ('20000000-0000-0000-0000-000000000003','foreign@example.test');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at) VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','owner','active',statement_timestamp()-interval '1 minute'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','member','active',statement_timestamp()-interval '1 minute'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','manager','active',statement_timestamp()-interval '1 minute'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','owner','active',statement_timestamp()-interval '1 minute');

CREATE FUNCTION pg_temp.expect_tenant_people() RETURNS void LANGUAGE plpgsql AS $proof$
DECLARE payload jsonb;
BEGIN
 payload:=public.p6_admin_people('tenant','10000000-0000-0000-0000-000000000001',0);
 IF (payload->>'total')::integer IS DISTINCT FROM 2 OR jsonb_array_length(payload->'rows') IS DISTINCT FROM 2
   OR payload::text LIKE '%foreign@example.test%' OR payload::text LIKE '%Synthetic B%'
   OR payload->'rows'->0->>'role' IS DISTINCT FROM 'owner'
   OR payload->'rows'->0->'memberships'->0->'module_keys' IS DISTINCT FROM 'null'::jsonb
   OR payload->'rows'->0->'last_activity' IS DISTINCT FROM 'null'::jsonb
   OR payload->'rows'->0->'platform_status' IS DISTINCT FROM 'null'::jsonb
   OR has_function_privilege('anon','public.p6_admin_people(text,uuid,integer)','EXECUTE')
   OR has_function_privilege('service_role','public.p6_admin_people(text,uuid,integer)','EXECUTE')
 THEN RAISE EXCEPTION 'Tenant, projection or ACL boundaries'; END IF;
END $proof$;
CREATE FUNCTION pg_temp.expect_people_denied(scope text,org uuid,start_at integer,expected_code text) RETURNS void LANGUAGE plpgsql AS $proof$
BEGIN
 BEGIN
   PERFORM public.p6_admin_people(scope,org,start_at);
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM=expected_code THEN RETURN; END IF;
   RAISE;
 END;
 RAISE EXCEPTION 'Expected %',expected_code;
END $proof$;
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
SET fixture.aal = 'aal2';
SET fixture.session = 'active';
SELECT pg_temp.expect_tenant_people();
SET fixture.founder = 'yes';
SELECT pg_temp.expect_tenant_people();
SELECT pg_temp.expect_people_denied('platform',NULL,0,'TENANT_DENIED');
SELECT pg_temp.expect_people_denied('tenant','10000000-0000-0000-0000-000000000002',0,'ROLE_DENIED');
SELECT pg_temp.expect_people_denied('tenant','10000000-0000-0000-0000-000000000001',-1,'VALIDATION_ERROR');
SET fixture.aal = 'aal1';
SELECT pg_temp.expect_people_denied('tenant','10000000-0000-0000-0000-000000000001',0,'MFA_REQUIRED');
SET fixture.aal = 'aal2';
SET fixture.session = 'revoked';
SELECT pg_temp.expect_people_denied('tenant','10000000-0000-0000-0000-000000000001',0,'SESSION_REVOKED');
SET fixture.session = 'active';
RESET ROLE;
INSERT INTO public.canonical_access_grants VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','admin','ADMIN','tenant',NULL,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
SET ROLE authenticated;
SELECT pg_temp.expect_people_denied('tenant','10000000-0000-0000-0000-000000000001',0,'ROLE_DENIED');
RESET ROLE;

\ir admin-people-demo-tenant-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('public.p6_admin_people(text,uuid,integer)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_verified_tenant_role(uuid)') IS NULL
   OR public.p6_admin_sessions('tenant',NULL,0) IS DISTINCT FROM 'already present'
   OR (SELECT count(*) FROM public.organization_members) <> 4
   OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.people.read'
     AND organization_id='10000000-0000-0000-0000-000000000001'
     AND metadata->>'authority_source'='tenant_owner') <> 2
 THEN RAISE EXCEPTION 'Rollback or audited authority'; END IF;
 RAISE NOTICE 'PASS tenant people, actual Founder membership, AAL2, bounded projections, isolated audit and rollback';
END
$proof$;
