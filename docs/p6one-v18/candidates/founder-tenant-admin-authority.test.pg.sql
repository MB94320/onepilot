\set ON_ERROR_STOP on
-- Run only against an empty, isolated PostgreSQL instance. The runner must
-- extract feature_entitled from P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql.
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
 AS $fixture$ SELECT CASE current_setting('fixture.founder',true) WHEN 'yes' THEN true WHEN 'no' THEN false END $fixture$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE plpgsql
 AS $fixture$ BEGIN
  IF current_setting('fixture.session',true) IS DISTINCT FROM 'active' THEN
   RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
 END $fixture$;
REVOKE ALL ON FUNCTION p6one_session_read.require_active(boolean) FROM PUBLIC,authenticated;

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
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql
 AS $fixture$ SELECT CASE WHEN public.is_platform_superadmin() THEN 'platform_founder' END $fixture$;
\ir feature-entitled.fixture.sql
\ir founder-tenant-admin-authority.sql

INSERT INTO public.platform_plan_versions VALUES ('30000000-0000-0000-0000-000000000001',3);
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',true,'active'),
 ('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES ('30000000-0000-0000-0000-000000000001','module.admin',true);
INSERT INTO public.canonical_role_permissions VALUES ('tenant_owner','admin','ADMIN'),('tenant_admin','admin','ADMIN');
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at) VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','owner','active',statement_timestamp()-interval '1 minute'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','admin','active',statement_timestamp()-interval '1 minute');

CREATE FUNCTION pg_temp.expect_founder_tenant_role(expected text) RETURNS void LANGUAGE plpgsql AS $proof$
DECLARE org uuid := '10000000-0000-0000-0000-000000000001';
BEGIN
 IF public.p6_admin_verified_tenant_role(org) IS DISTINCT FROM expected THEN
   RAISE EXCEPTION 'Unexpected tenant role, wanted %',expected;
 END IF;
END $proof$;
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
SET fixture.aal = 'aal2';
SET fixture.session = 'active';
SET fixture.founder = 'yes';
SELECT pg_temp.expect_founder_tenant_role('tenant_owner');
DO $proof$
BEGIN
 IF public.current_organization_role('10000000-0000-0000-0000-000000000001') IS DISTINCT FROM 'platform_founder'
   OR public.p6_admin_verified_tenant_role('10000000-0000-0000-0000-000000000002') IS NOT NULL
   OR has_function_privilege('anon','public.p6_admin_verified_tenant_role(uuid)','EXECUTE')
   OR has_function_privilege('service_role','public.p6_admin_verified_tenant_role(uuid)','EXECUTE')
   OR has_table_privilege('authenticated','public.organization_members','INSERT')
   OR has_table_privilege('authenticated','public.canonical_access_grants','SELECT')
 THEN RAISE EXCEPTION 'Identity separation, other tenant, ACL or mutation boundary'; END IF;
END
$proof$;

SET fixture.aal = 'aal1';
SELECT pg_temp.expect_founder_tenant_role(NULL);
SET fixture.aal = 'aal2';
SET fixture.session = 'revoked';
SELECT pg_temp.expect_founder_tenant_role(NULL);
SET fixture.session = 'active';
SET fixture.founder = 'no';
SELECT pg_temp.expect_founder_tenant_role(NULL);
SET fixture.founder = '';
SELECT pg_temp.expect_founder_tenant_role(NULL);
SET fixture.founder = 'yes';
RESET ROLE;

UPDATE public.organization_members SET role='admin' WHERE user_id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT pg_temp.expect_founder_tenant_role('tenant_admin');
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=false;
SET ROLE authenticated;
SELECT pg_temp.expect_founder_tenant_role(NULL);
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=true;
INSERT INTO public.canonical_access_grants VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','admin','ADMIN','tenant',NULL,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
SET ROLE authenticated;
SELECT pg_temp.expect_founder_tenant_role(NULL);
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp();
UPDATE public.organization_members SET ends_at=statement_timestamp() WHERE user_id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT pg_temp.expect_founder_tenant_role(NULL);
RESET ROLE;
UPDATE public.organization_members SET ends_at=NULL,role='external' WHERE user_id='20000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT pg_temp.expect_founder_tenant_role(NULL);
RESET ROLE;

\ir founder-tenant-admin-authority-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('public.p6_admin_verified_tenant_role(uuid)') IS NOT NULL
   OR (SELECT count(*) FROM public.organization_members) <> 2
   OR (SELECT count(*) FROM public.canonical_access_grants) <> 1
 THEN RAISE EXCEPTION 'Rollback or data boundary'; END IF;
 RAISE NOTICE 'PASS Founder actual administration, other tenant, licence, AAL2, explicit deny, ACL and rollback';
END
$proof$;
