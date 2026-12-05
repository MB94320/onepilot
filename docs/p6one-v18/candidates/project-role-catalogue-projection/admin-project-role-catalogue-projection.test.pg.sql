CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_admin_membership;
CREATE SCHEMA p6one_admin_access_delegation;
CREATE SCHEMA p6one_admin_project_roles;
CREATE SEQUENCE public.fixture_decisions;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,owner_user_id uuid);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text);
CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY);
CREATE TABLE public.canonical_role_registry(role_key text PRIMARY KEY,platform_role boolean);
CREATE TABLE public.canonical_module_registry(module_key text PRIMARY KEY);
CREATE TABLE public.canonical_scope_registry(scope_key text PRIMARY KEY,resource_bound boolean);
CREATE TABLE public.canonical_permission_registry(permission_key text PRIMARY KEY);
CREATE TABLE public.platform_subscriptions(organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE p6one_admin_project_roles.assignments(id uuid PRIMARY KEY,organization_id uuid,user_id uuid,project_id uuid,created_at timestamptz,created_by uuid);

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $$;
CREATE FUNCTION p6one_admin_membership.require_authority(p_tenant uuid) RETURNS text LANGUAGE plpgsql STABLE
 AS $$ BEGIN
 IF p_tenant<>'10000000-0000-4000-8000-000000000001'::uuid
   OR auth.uid() IS DISTINCT FROM '20000000-0000-4000-8000-000000000001'::uuid
   OR current_setting('fixture.aal',true) IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN 'tenant_admin';
 END $$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
 AS $$ BEGIN
 PERFORM nextval('public.fixture_decisions');
 PERFORM pg_sleep(0.002);
 RETURN $1='10000000-0000-4000-8000-000000000001'::uuid
   AND auth.uid()='20000000-0000-4000-8000-000000000001'::uuid
   AND current_setting('fixture.aal',true)='aal2'
   AND ($2,$3) IS DISTINCT FROM ('projects',nullif(current_setting('fixture.deny_action',true),''));
 END $$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT true$$;
CREATE FUNCTION p6one_admin_access_delegation.supported(text,text,text) RETURNS boolean LANGUAGE sql STABLE
 AS $$
 SELECT ($1,$2,$3) IN (('projects','READ','project'),('finance','READ','project'),
                       ('projects','APPROVE','projects.governance'),('projects','WRITE','projects.governance'))
 $$;
CREATE FUNCTION p6one_admin_access_delegation.tenant_submodule_contracts()
 RETURNS TABLE(scope_key text,founder_authority_scope text) LANGUAGE sql STABLE AS $$SELECT NULL::text,NULL::text WHERE false$$;
CREATE FUNCTION p6one_admin_project_roles.permissions(p_role text)
 RETURNS TABLE(module_key text,permission_key text,scope_key text) LANGUAGE sql STABLE
 AS $$SELECT v.module_key,'READ','project' FROM (VALUES ('projects'),('finance')) v(module_key)
 WHERE p_role IN ('member','manager')$$;
CREATE FUNCTION p6one_admin_project_roles.project_row(row_data p6one_admin_project_roles.assignments)
 RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT to_jsonb(row_data)$$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.options(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 RETURN jsonb_build_object('organization_id',p_tenant,'options',coalesce((
   SELECT jsonb_agg(jsonb_build_object('module_key',m.module_key,'permission_key',permission.permission_key,'scope_key',catalog.scope_key)
     ORDER BY m.module_key,catalog.scope_key,permission.permission_key)
   FROM public.canonical_module_registry m
   CROSS JOIN (SELECT scope_key FROM public.canonical_scope_registry WHERE resource_bound) catalog
   JOIN public.canonical_permission_registry permission
     ON p6one_admin_access_delegation.supported(m.module_key,permission.permission_key,catalog.scope_key)
   LEFT JOIN p6one_admin_access_delegation.tenant_submodule_contracts() tc ON tc.scope_key=catalog.scope_key
   WHERE public.p6one_authorize(p_tenant,m.module_key,permission.permission_key,'tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'READ','tenant',NULL) IS TRUE
     AND public.p6one_authorize(p_tenant,m.module_key,'SHARE','tenant',NULL) IS TRUE
     AND (tc.scope_key IS NULL OR (
       public.p6one_authorize(p_tenant,m.module_key,'READ',CASE WHEN public.is_platform_superadmin() THEN tc.founder_authority_scope ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE
       AND public.p6one_authorize(p_tenant,m.module_key,'SHARE',CASE WHEN public.is_platform_superadmin() THEN tc.founder_authority_scope ELSE catalog.scope_key END,
         CASE WHEN public.is_platform_superadmin() THEN NULL::uuid ELSE p_tenant END) IS TRUE))
     AND EXISTS (
       SELECT FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements pe
         ON pe.plan_version_id=s.plan_version_id AND pe.entitlement_key='module.'||m.module_key AND pe.enabled
       WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('active','trialing')
     )
 ),'[]'::jsonb));
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_project_roles.catalog(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_rows jsonb;
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 SELECT coalesce(jsonb_agg(to_jsonb(entries) ORDER BY entries.role_key),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT r.role_key,CASE WHEN r.role_key='member' THEN ARRAY['external'] ELSE ARRAY['member','external'] END AS eligible_primary_roles,
     (SELECT jsonb_agg(to_jsonb(permission) ORDER BY permission.module_key)
       FROM p6one_admin_project_roles.permissions(r.role_key) permission) AS permissions
   FROM public.canonical_role_registry r
   WHERE r.role_key IN ('member','manager') AND NOT r.platform_role
     AND (SELECT count(*) FROM p6one_admin_project_roles.permissions(r.role_key))=2
     AND NOT EXISTS (
       SELECT FROM p6one_admin_project_roles.permissions(r.role_key) permission
       WHERE NOT EXISTS (
         SELECT FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
           options(module_key text,permission_key text,scope_key text)
         WHERE options.module_key=permission.module_key AND options.permission_key=permission.permission_key
           AND options.scope_key=permission.scope_key
       )
     )
 ) entries;
 RETURN jsonb_build_object('organization_id',p_tenant,'profiles',v_rows);
END
$function$;

CREATE OR REPLACE FUNCTION public.p6_admin_project_role_profiles(p_tenant uuid, p_recipient uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_assignments jsonb;
 v_catalog jsonb;
BEGIN
 v_assignments:=p6one_admin_project_roles.list_with_responsibilities(p_tenant,p_recipient);
 v_catalog:=p6one_admin_project_roles.catalog(p_tenant);
 IF p6one_admin_project_roles.responsibilities_available(p_tenant) THEN
  v_catalog:=jsonb_set(v_catalog,'{profiles}',v_catalog->'profiles'||jsonb_build_array(
    jsonb_build_object('role_key','project_director','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_director' AND (p6one_admin_access_delegation.options(p_tenant)->'options')
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key)))),
    jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_manager' AND (p6one_admin_access_delegation.options(p_tenant)->'options')
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key))))
  ));
 END IF;
 RETURN jsonb_build_object('assignments',v_assignments,'catalog',v_catalog);
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_project_roles.responsibilities_available(p_tenant uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT EXISTS (
   SELECT FROM jsonb_to_recordset(p6one_admin_access_delegation.options(p_tenant)->'options')
     option(module_key text,permission_key text,scope_key text)
   WHERE option.module_key='projects' AND option.permission_key='READ' AND option.scope_key='project'
 )
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_project_roles.governance_contracts()
 RETURNS TABLE(role_key text, module_key text, permission_key text, scope_key text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT r.role_key,c.module_key,c.permission_key,c.scope_key
 FROM (VALUES ('project_manager','projects','WRITE','projects.governance'),
              ('project_director','projects','APPROVE','projects.governance')) c(role_key,module_key,permission_key,scope_key)
 JOIN public.canonical_role_registry r USING(role_key)
 WHERE NOT r.platform_role AND p6one_admin_access_delegation.supported(c.module_key,c.permission_key,c.scope_key)
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_access_delegation.require_admin(p_tenant uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_role text := p6one_admin_membership.require_authority(p_tenant);
BEGIN
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin')
    OR public.p6one_authorize(p_tenant,'admin','ADMIN','tenant',NULL) IS NOT TRUE
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 RETURN v_role;
END
$function$;

CREATE OR REPLACE FUNCTION p6one_admin_project_roles.list_with_responsibilities(p_tenant uuid, p_recipient uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_rows jsonb;
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 IF p_recipient IS NULL OR p_recipient=auth.uid() OR NOT EXISTS (
   SELECT FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
   WHERE m.organization_id=p_tenant AND m.user_id=p_recipient AND m.role IN ('member','user','external','manager')
     AND m.user_id IS DISTINCT FROM o.owner_user_id
     AND NOT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_recipient)
 ) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(entries.row_data ORDER BY entries.created_at DESC,entries.id),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT a.created_at,a.id,p6one_admin_project_roles.project_row(a) AS row_data
   FROM p6one_admin_project_roles.assignments a
   WHERE a.organization_id=p_tenant AND a.user_id=p_recipient
     AND (public.p6one_authorize(p_tenant,'projects','READ','project',a.project_id) IS TRUE OR a.created_by=auth.uid())
   ORDER BY a.created_at DESC,a.id LIMIT 101
 ) entries;
 IF jsonb_array_length(v_rows)>100 THEN RAISE EXCEPTION 'SOURCE_OF_TRUTH_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_recipient,'rows',v_rows);
END
$function$;

REVOKE ALL ON FUNCTION public.p6_admin_project_role_profiles(uuid,uuid),p6one_admin_project_roles.catalog(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_project_role_profiles(uuid,uuid),p6one_admin_project_roles.catalog(uuid) TO authenticated;
GRANT USAGE ON SCHEMA p6one_admin_project_roles TO authenticated;
CREATE TEMP TABLE acl_before AS
 SELECT oid,proacl::text acl,proowner owner,prosecdef secdef FROM pg_proc WHERE oid IN (
 'public.p6_admin_project_role_profiles(uuid,uuid)'::regprocedure,'p6one_admin_project_roles.catalog(uuid)'::regprocedure);
CREATE FUNCTION public.fixture_assert(value boolean,message text) RETURNS void LANGUAGE plpgsql
 AS $$BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION '%',message; END IF; END$$;
CREATE FUNCTION public.fixture_denied(statement text) RETURNS void LANGUAGE plpgsql
 AS $$BEGIN EXECUTE statement; RAISE EXCEPTION 'Expected 42501'; EXCEPTION WHEN insufficient_privilege THEN RETURN; END$$;

\set tenant '10000000-0000-4000-8000-000000000001'
\set outside '10000000-0000-4000-8000-000000000002'
\set issuer '20000000-0000-4000-8000-000000000001'
\set recipient '20000000-0000-4000-8000-000000000002'
\set owner '20000000-0000-4000-8000-000000000003'
\set linked_project '30000000-0000-4000-8000-000000000001'
\set plan '40000000-0000-4000-8000-000000000001'
INSERT INTO public.organizations VALUES(:'tenant',:'owner'),(:'outside',:'owner');
INSERT INTO public.organization_members VALUES(:'tenant',:'issuer','admin'),(:'tenant',:'recipient','member'),(:'tenant',:'owner','owner');
INSERT INTO public.canonical_role_registry VALUES('member',false),('manager',false),('project_manager',false),('project_director',false);
INSERT INTO public.canonical_module_registry VALUES('projects'),('finance'),('resources');
INSERT INTO public.canonical_scope_registry VALUES('tenant',false),('project',true),('projects.governance',true);
INSERT INTO public.canonical_permission_registry VALUES('READ'),('WRITE'),('APPROVE'),('SHARE');
INSERT INTO public.platform_subscriptions VALUES(:'tenant',:'plan',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES(:'plan','module.projects',true),(:'plan','module.finance',true);
INSERT INTO p6one_admin_project_roles.assignments VALUES('50000000-0000-4000-8000-000000000001',:'tenant',:'recipient',:'linked_project',statement_timestamp(),:'issuer');

SET fixture.uid=:'issuer';
SET fixture.aal='aal2';
SET fixture.deny_action='WRITE';

SELECT setval('public.fixture_decisions',1,false);
SET ROLE authenticated;
SELECT clock_timestamp() AS started \gset
SELECT public.p6_admin_project_role_profiles(:'tenant',:'recipient') AS original \gset
SELECT round(1000*extract(epoch from clock_timestamp()-:'started'::timestamptz),2) AS original_ms \gset
RESET ROLE;
SELECT last_value AS original_checks FROM public.fixture_decisions \gset
SET ROLE authenticated;
SELECT p6one_admin_project_roles.catalog(:'tenant') AS original_catalog \gset
SELECT public.fixture_assert(:'original'::jsonb#>'{catalog,profiles}' @>
 '[{"role_key":"project_manager","governance_option":null},{"role_key":"project_director","governance_option":{"role_key":"project_director","module_key":"projects","permission_key":"APPROVE","scope_key":"projects.governance"}}]'::jsonb,
 'the unchanged role response contains permitted director capability and denies manager governance WRITE');
RESET ROLE;

\ir admin-project-role-catalogue-projection.sql
SELECT setval('public.fixture_decisions',1,false);
SET ROLE authenticated;
SELECT clock_timestamp() AS started \gset
SELECT public.p6_admin_project_role_profiles(:'tenant',:'recipient') AS optimized \gset
SELECT round(1000*extract(epoch from clock_timestamp()-:'started'::timestamptz),2) AS optimized_ms \gset
RESET ROLE;
SELECT last_value AS optimized_checks FROM public.fixture_decisions \gset
SELECT public.fixture_assert(:'optimized_checks'::int<:'original_checks'::int,
 'authorization checks run fewer times with identical roles');
SELECT :'original_checks'::int AS authorization_checks_before,:'optimized_checks'::int AS authorization_checks_after,
 :'original_ms'::numeric AS synthetic_ms_before,:'optimized_ms'::numeric AS synthetic_ms_after;
SELECT public.fixture_assert(NOT EXISTS (
 SELECT FROM acl_before a JOIN pg_proc f ON f.oid=a.oid
 WHERE (f.proacl::text,f.proowner,f.prosecdef) IS DISTINCT FROM (a.acl,a.owner,a.secdef)
) AND NOT has_function_privilege('authenticated','p6one_admin_project_roles.catalog_from_options(uuid,jsonb)','EXECUTE')
 AND NOT has_function_privilege('anon','p6one_admin_project_roles.catalog_from_options(uuid,jsonb)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_admin_project_roles.catalog_from_options(uuid,jsonb)','EXECUTE'),
 'the helper stays private and existing owners, grants and security mode are intact');
SET ROLE authenticated;
SELECT public.fixture_assert(:'optimized'::jsonb=:'original'::jsonb
 AND p6one_admin_project_roles.catalog(:'tenant')=:'original_catalog'::jsonb,
 'exact result contracts, assignment listing and catalogue ordering are unchanged');
SELECT public.fixture_denied(format('SELECT public.p6_admin_project_role_profiles(%L,%L)',:'outside',:'recipient'));
SELECT public.fixture_denied(format('SELECT public.p6_admin_project_role_profiles(%L,%L)',:'tenant',:'owner'));
SELECT public.fixture_denied(format('SELECT public.p6_admin_project_role_profiles(%L,%L)',:'tenant',:'issuer'));
SET fixture.aal='aal1';
SELECT public.fixture_denied(format('SELECT public.p6_admin_project_role_profiles(%L,%L)',:'tenant',:'recipient'));
SET fixture.aal='aal2';
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=false WHERE entitlement_key='module.projects';
SET ROLE authenticated;
SELECT public.fixture_assert(public.p6_admin_project_role_profiles(:'tenant',:'recipient')#>'{catalog,profiles}'='[]'::jsonb,
 'no role is offered after loss of the project entitlement');
RESET ROLE;
UPDATE public.canonical_plan_entitlements SET enabled=true WHERE entitlement_key='module.projects';

\ir admin-project-role-catalogue-projection-rollback.sql
SET ROLE authenticated;
SELECT public.fixture_assert(public.p6_admin_project_role_profiles(:'tenant',:'recipient')=:'original'::jsonb,
 'rollback restores the exact former read contract');
RESET ROLE;
SELECT public.fixture_assert(to_regprocedure('p6one_admin_project_roles.catalog_from_options(uuid,jsonb)') IS NULL,
 'rollback removes only the private projection helper');
\echo ADMIN_PROJECT_ROLE_CATALOGUE_PROJECTION_PASS