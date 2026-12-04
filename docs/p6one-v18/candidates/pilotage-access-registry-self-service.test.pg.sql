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
 AS $fixture$ SELECT coalesce(current_setting('fixture.founder',true)='yes',false) $fixture$;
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
CREATE TABLE public.canonical_access_grants (
 organization_id uuid,user_id uuid,module_key text,permission_key text,scope_key text,scope_id uuid,
 effect text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz
);
CREATE FUNCTION public.current_organization_role(org uuid) RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public
 AS $fixture$ SELECT CASE WHEN public.is_platform_superadmin() THEN 'platform_founder'
  ELSE (SELECT m.role FROM public.organization_members m WHERE m.user_id=auth.uid()
    AND m.organization_id=org AND m.status='active') END $fixture$;
CREATE FUNCTION public.current_hr_employee_id(org uuid) RETURNS uuid LANGUAGE sql
 AS $fixture$ SELECT NULL::uuid $fixture$;
CREATE FUNCTION public.p6one_authorize(org uuid, module text, action text) RETURNS boolean LANGUAGE sql
 AS $fixture$ SELECT false $fixture$;
CREATE TABLE public.platform_access_grants (
 id uuid PRIMARY KEY,organization_id uuid,user_id uuid,employee_id uuid,module_key text,
 submodule_keys text[],action_keys text[],status text DEFAULT 'active',effect text DEFAULT 'allow',
 access_level text DEFAULT 'view',permission_matrix jsonb,starts_at timestamptz,ends_at timestamptz,
 suspended_at timestamptz,archived_at timestamptz, created_at timestamptz NOT NULL DEFAULT statement_timestamp(), external_email text, justification text, can_export boolean, can_share boolean
);
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.platform_access_grants TO authenticated;

\ir feature-entitled.fixture.sql
\ir pilotage-access-registry-self-service.sql

INSERT INTO public.platform_plan_versions VALUES
 ('30000000-0000-0000-0000-000000000001',3);
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',true,'active'),
 ('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES
 ('30000000-0000-0000-0000-000000000001','module.pilotage',true);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at) VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','external','active',statement_timestamp()-interval '1 minute'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','member','active',statement_timestamp()-interval '1 minute');

INSERT INTO public.platform_access_grants(id,organization_id,user_id,module_key,submodule_keys,action_keys,external_email,justification,can_export,can_share) VALUES
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY[' Accès & partage ','objectifs'],ARRAY['view'],'synthetic@example.test','Internal synthetic reason',true,true),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY['objectifs'],ARRAY['view'],NULL,NULL,false,false),
 ('40000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','pilotage',ARRAY['accès & partage'],ARRAY['view'],NULL,NULL,false,false),
 ('40000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','pilotage',ARRAY['accès & partage'],ARRAY['view'],NULL,NULL,false,false),
 ('40000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','finance',ARRAY['finance.billing'],ARRAY['view'],NULL,NULL,false,false),
 ('40000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY[]::text[],ARRAY['view'],NULL,NULL,false,false),
 ('40000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY['accès & partage'],ARRAY['share'],NULL,NULL,false,false);

CREATE FUNCTION pg_temp.expect_pilotage_denied(org uuid) RETURNS void LANGUAGE plpgsql
AS $proof$
BEGIN
 PERFORM public.p6_pilotage_access_registry_self_service(org,0);
 RAISE EXCEPTION 'Delegation expected to be denied';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM <> 'ACCESS_REGISTRY_DENIED' THEN RAISE; END IF;
END
$proof$;

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
SET fixture.aal = 'aal2';
SET fixture.session = 'active';
DO $proof$
DECLARE org uuid := '10000000-0000-0000-0000-000000000001'; result jsonb;
BEGIN
 result := public.p6_pilotage_access_registry_self_service(p_tenant => org,p_limit => 1);
 IF public.p6one_authorize(org,'pilotage','READ') OR EXISTS(SELECT FROM public.platform_access_grants)
   OR result->>'scope' IS DISTINCT FROM 'own_pilotage_access'
   OR result->>'organization_id' IS DISTINCT FROM org::text
   OR jsonb_array_length(result->'rules') IS DISTINCT FROM 1
   OR result#>>'{rules,0,id}' IS DISTINCT FROM '40000000-0000-0000-0000-000000000001'
   OR result->'complete' IS DISTINCT FROM 'true'::jsonb
   OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(result#>'{rules,0}') k)
      IS DISTINCT FROM ARRAY['archived_at','effect','ends_at','id','starts_at','status']
 THEN RAISE EXCEPTION 'Own projection unexpectedly exposed scope, raw rows or unapproved data'; END IF;
 result := public.p6_pilotage_access_registry_self_service(p_tenant => org,p_limit => 0);
 IF result->'rules' IS DISTINCT FROM '[]'::jsonb OR result->'complete' IS DISTINCT FROM 'false'::jsonb
 THEN RAISE EXCEPTION 'Capability check returned registry data'; END IF;
 PERFORM pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000002');
 BEGIN
   PERFORM public.p6_pilotage_access_registry_self_service(org,101);
   RAISE EXCEPTION 'Expected bounded projection';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
END
$proof$;

SET fixture.uid = '20000000-0000-0000-0000-000000000002';
DO $proof$
DECLARE result jsonb;
BEGIN
 result := public.p6_pilotage_access_registry_self_service('10000000-0000-0000-0000-000000000002');
 IF result#>>'{rules,0,id}' IS DISTINCT FROM '40000000-0000-0000-0000-000000000004'
   OR jsonb_array_length(result->'rules') IS DISTINCT FROM 1
 THEN RAISE EXCEPTION 'Tenant B own projection is wrong'; END IF;
 PERFORM pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
END
$proof$;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
SET fixture.aal = 'aal1';
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
SET fixture.aal = 'aal2';
SET fixture.session = 'revoked';
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
SET fixture.session = 'active';
RESET ROLE;

UPDATE public.platform_access_grants SET ends_at=statement_timestamp() WHERE id='40000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
RESET ROLE;
UPDATE public.platform_access_grants SET ends_at=NULL WHERE id='40000000-0000-0000-0000-000000000001';
UPDATE public.platform_access_grants SET effect='deny' WHERE id='40000000-0000-0000-0000-000000000006';
SET ROLE authenticated;
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
RESET ROLE;
UPDATE public.platform_access_grants SET effect='allow' WHERE id='40000000-0000-0000-0000-000000000006';
INSERT INTO public.canonical_access_grants VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage','READ','tenant',NULL,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
SET ROLE authenticated;
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp();
INSERT INTO public.canonical_access_grants VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage','READ','accès & partage',NULL,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
SET ROLE authenticated;
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp();
UPDATE public.canonical_plan_entitlements SET enabled=false;
SET ROLE authenticated;
SELECT pg_temp.expect_pilotage_denied('10000000-0000-0000-0000-000000000001');
RESET ROLE;

DO $proof$
BEGIN
 IF has_function_privilege('anon','public.p6_pilotage_access_registry_self_service(uuid,integer)','EXECUTE')
    OR has_function_privilege('service_role','public.p6_pilotage_access_registry_self_service(uuid,integer)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.p6_pilotage_access_registry_self_service(uuid,integer)','EXECUTE')
    OR has_table_privilege('authenticated','public.platform_access_grants','INSERT')
    OR EXISTS(SELECT FROM pg_policy WHERE polrelid='public.platform_access_grants'::regclass)
 THEN RAISE EXCEPTION 'Unexpected privileges or RLS policies'; END IF;
END
$proof$;

\ir pilotage-access-registry-self-service-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('public.p6_pilotage_access_registry_self_service(uuid,integer)') IS NOT NULL
   OR to_regnamespace('p6one_pilotage_access_registry') IS NOT NULL
   OR (SELECT count(*) FROM public.platform_access_grants) <> 7
   OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 THEN RAISE EXCEPTION 'Rollback did not preserve prior objects or rows'; END IF;
 RAISE NOTICE 'PILOTAGE_SELF_SERVICE_PASS';
END
$proof$;
