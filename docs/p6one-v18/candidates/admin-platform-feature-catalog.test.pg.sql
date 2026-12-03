\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_commercial;
CREATE SCHEMA p6one_session_read;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT NULLIF(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.platform',true)='active'
$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $1 AND current_setting('fixture.session',true)='active' THEN auth.uid() END
$$;

CREATE TABLE public.canonical_module_registry(module_key text PRIMARY KEY,fr_label text,active boolean);
CREATE TABLE public.canonical_entitlement_registry(entitlement_key text PRIMARY KEY,module_key text);
CREATE TABLE p6one_commercial.feature_catalog(
 feature_key text PRIMARY KEY,category text,fr_label text,description text,entitlement_key text,availability text,display_order integer,scope_note text
);
ALTER TABLE p6one_commercial.feature_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_commercial.feature_catalog FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_commercial.feature_catalog FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO public.canonical_module_registry VALUES ('quality','Qualité',true),('legacy','Ancien module',false);
INSERT INTO public.canonical_entitlement_registry VALUES ('feature.quality_advanced','quality'),('feature.internal',NULL),('feature.legacy','legacy');
INSERT INTO p6one_commercial.feature_catalog VALUES
 ('ai.future','IA','Assistant à venir','Description','feature.internal','PLANNED',30,'Scope'),
 ('quality.capa','Qualité','Audits','Description','feature.quality_advanced','AVAILABLE',10,'Scope'),
 ('legacy.options','Services','Option contractuelle','Description','feature.legacy','CONTRACT',20,'Scope');

\ir admin-platform-feature-catalog.sql

DO $acl$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_feature_catalog()','EXECUTE')
    OR has_function_privilege('service_role','public.p6_admin_feature_catalog()','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.p6_admin_feature_catalog()','EXECUTE')
    OR has_table_privilege('authenticated','p6one_commercial.feature_catalog','SELECT')
    OR (SELECT prosecdef FROM pg_proc WHERE oid='public.p6_admin_feature_catalog()'::regprocedure)
 THEN RAISE EXCEPTION 'Catalog ACL failed'; END IF;
END
$acl$;

CREATE FUNCTION public.fixture_expect_catalog_denial(p_error text) RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM public.p6_admin_feature_catalog();
 RAISE EXCEPTION 'expected failure %',p_error;
EXCEPTION WHEN OTHERS THEN
 IF SQLERRM<>p_error THEN RAISE; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000003';
SET fixture.platform='active';
SET fixture.aal='aal1';
SET fixture.session='active';
SELECT public.fixture_expect_catalog_denial('MFA_REQUIRED');
SET fixture.aal='aal2';
SET fixture.platform='tenant_admin';
SELECT public.fixture_expect_catalog_denial('ROLE_DENIED');
SET fixture.platform='active';
SET fixture.session='expired';
SELECT public.fixture_expect_catalog_denial('SESSION_REQUIRED');
SET fixture.session='active';
DO $positive$
DECLARE data jsonb:=public.p6_admin_feature_catalog();
BEGIN
 IF data->>'scope' IS DISTINCT FROM 'platform' OR jsonb_array_length(data->'rows')<>3
    OR data#>>'{rows,0,feature_key}' IS DISTINCT FROM 'quality.capa'
    OR data#>>'{rows,0,module_active}' IS DISTINCT FROM 'true'
    OR data#>>'{rows,1,availability}' IS DISTINCT FROM 'CONTRACT'
    OR data#>>'{rows,1,module_active}' IS DISTINCT FROM 'false'
    OR data#>'{rows,2,module_key}' IS DISTINCT FROM 'null'::jsonb
    OR data#>>'{rows,2,availability}' IS DISTINCT FROM 'PLANNED'
 THEN RAISE EXCEPTION 'Mismatch in recorded feature projection'; END IF;
END
$positive$;
RESET ROLE;

\ir admin-platform-feature-catalog-rollback.sql

DO $rollback$
BEGIN
 IF to_regnamespace('p6one_admin_feature_catalog') IS NOT NULL
    OR to_regprocedure('public.p6_admin_feature_catalog()') IS NOT NULL
    OR (SELECT count(*) FROM p6one_commercial.feature_catalog)<>3
    OR has_table_privilege('authenticated','p6one_commercial.feature_catalog','SELECT')
 THEN RAISE EXCEPTION 'Rollback or source data changed'; END IF;
END
$rollback$;
SELECT 'ADMIN_PLATFORM_FEATURE_CATALOG_READ_AND_ROLLBACK_QUALIFIED' AS proof;
