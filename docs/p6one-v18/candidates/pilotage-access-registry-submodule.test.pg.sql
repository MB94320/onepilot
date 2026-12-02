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
 id integer PRIMARY KEY,organization_id uuid,user_id uuid,employee_id uuid,module_key text,
 submodule_keys text[],action_keys text[],status text DEFAULT 'active',effect text DEFAULT 'allow',
 access_level text DEFAULT 'view',permission_matrix jsonb,starts_at timestamptz,ends_at timestamptz,
 suspended_at timestamptz,archived_at timestamptz
);
ALTER TABLE public.platform_access_grants ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.platform_access_grants TO authenticated;
\ir feature-entitled.fixture.sql
\ir pilotage-access-registry-select.sql
\ir pilotage-access-registry-submodule.sql

INSERT INTO public.platform_plan_versions VALUES
 ('30000000-0000-0000-0000-000000000001',3);
INSERT INTO public.platform_subscriptions VALUES
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',true,'active'),
 ('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES
 ('30000000-0000-0000-0000-000000000001','module.pilotage',true);
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at) VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','external','active',statement_timestamp()-interval '1 minute');
INSERT INTO public.platform_access_grants(id,organization_id,user_id,module_key,submodule_keys,action_keys) VALUES
 (1,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY['accès & partage'],ARRAY['view']),
 (2,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY['objectifs'],ARRAY['view']),
 (3,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','pilotage',ARRAY['accès & partage'],ARRAY['view']),
 (4,'10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','pilotage',ARRAY['accès & partage'],ARRAY['view']),
 (5,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','finance',ARRAY['finance.billing'],ARRAY['view']),
 (6,'10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage',ARRAY[]::text[],ARRAY['view']);

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-0000-0000-000000000001';
SET fixture.aal = 'aal2';
SET fixture.session = 'active';
DO $proof$
DECLARE org uuid := '10000000-0000-0000-0000-000000000001';
BEGIN
 IF public.p6one_authorize(org,'pilotage','READ') OR NOT public.p6_pilotage_access_registry_delegated(org)
   OR (SELECT array_agg(id) FROM public.platform_access_grants) IS DISTINCT FROM ARRAY[1]
 THEN RAISE EXCEPTION 'Exact delegation did not preserve the module boundary'; END IF;
 IF public.p6_pilotage_access_registry_delegated('10000000-0000-0000-0000-000000000002')
 THEN RAISE EXCEPTION 'Cross tenant'; END IF;
 IF has_function_privilege('anon','public.p6_pilotage_access_registry_delegated(uuid)','EXECUTE')
    OR has_function_privilege('service_role','public.p6_pilotage_access_registry_delegated(uuid)','EXECUTE')
    OR has_table_privilege('authenticated','public.platform_access_grants','INSERT')
 THEN RAISE EXCEPTION 'Unexpected privileges'; END IF;
END
$proof$;

CREATE FUNCTION pg_temp.delegation_denied() RETURNS void LANGUAGE plpgsql AS $proof$
BEGIN
 IF public.p6_pilotage_access_registry_delegated('10000000-0000-0000-0000-000000000001')
  OR EXISTS(SELECT FROM public.platform_access_grants)
 THEN RAISE EXCEPTION 'Delegation expected to be denied'; END IF;
END $proof$;
SET fixture.aal = 'aal1';
SELECT pg_temp.delegation_denied();
SET fixture.aal = 'aal2';
SET fixture.session = 'revoked';
SELECT pg_temp.delegation_denied();
SET fixture.session = 'active';
RESET ROLE;

UPDATE public.platform_access_grants SET action_keys=ARRAY['share'] WHERE id=1;
SET ROLE authenticated;
SELECT pg_temp.delegation_denied();
RESET ROLE;
UPDATE public.platform_access_grants SET action_keys=ARRAY['view'],permission_matrix='{"accès & partage":{"level":"none"}}' WHERE id=1;
SET ROLE authenticated;
SELECT pg_temp.delegation_denied();
RESET ROLE;
UPDATE public.platform_access_grants SET permission_matrix=NULL,ends_at=statement_timestamp() WHERE id=1;
SET ROLE authenticated;
SELECT pg_temp.delegation_denied();
RESET ROLE;
UPDATE public.platform_access_grants SET ends_at=NULL WHERE id=1;
UPDATE public.canonical_plan_entitlements SET enabled=false;
SET ROLE authenticated;
SELECT pg_temp.delegation_denied();
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=true;
UPDATE public.platform_access_grants SET effect='deny' WHERE id=6;
SET ROLE authenticated;
SELECT pg_temp.delegation_denied();
RESET ROLE;
UPDATE public.platform_access_grants SET effect='allow' WHERE id=6;
INSERT INTO public.canonical_access_grants VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pilotage','READ','tenant',NULL,'deny',statement_timestamp()-interval '1 minute',NULL,NULL);
SET ROLE authenticated;
SELECT pg_temp.delegation_denied();
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=statement_timestamp();
UPDATE public.organization_members SET revoked_at=statement_timestamp();
SET ROLE authenticated;
SET fixture.founder = 'yes';
SELECT pg_temp.delegation_denied();
RESET ROLE;

\ir pilotage-access-registry-submodule-rollback.sql
DO $proof$
BEGIN
 IF to_regprocedure('public.p6_pilotage_access_registry_delegated(uuid)') IS NOT NULL
   OR to_regprocedure('p6one_pilotage_access_registry.active_aal2()') IS NULL
   OR (SELECT count(*) FROM public.platform_access_grants) <> 6
 THEN RAISE EXCEPTION 'Rollback did not preserve prior objects or rows'; END IF;
 RAISE NOTICE 'PASS exact Pilotage delegation, licence, active AAL2, explicit denies, sibling scope and rollback';
END
$proof$;
