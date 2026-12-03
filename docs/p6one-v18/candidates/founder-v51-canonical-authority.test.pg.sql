\set ON_ERROR_STOP on
-- Only in a disposable local PostgreSQL database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_verified_tenant_admin;
CREATE SCHEMA p6one_finance_period;
CREATE SCHEMA p6one_commercial;
GRANT USAGE ON SCHEMA p6one_commercial TO authenticated;
CREATE SCHEMA p6one_session_read;
GRANT USAGE ON SCHEMA auth,p6one_finance_period TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('iss',current_setting('fixture.iss',true),
  'session_id',current_setting('fixture.session',true),'aal',current_setting('fixture.aal',true),
  'role','authenticated')
$$;
CREATE TABLE auth.users(id uuid, deleted_at timestamptz, banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid, user_id uuid, aal text, not_after timestamptz);
CREATE TABLE auth.mfa_factors(user_id uuid,status text);
CREATE TABLE public.organizations(id uuid primary key,slug text not null);
CREATE TABLE public.platform_superadmins(user_id uuid,status text,starts_at timestamptz,
 ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text,
 starts_at timestamptz,ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.platform_plan_versions(id uuid,version integer);
CREATE TABLE public.platform_subscriptions(organization_id uuid,plan_version_id uuid,is_current boolean,status text);
CREATE TABLE public.canonical_plan_entitlements(plan_version_id uuid,entitlement_key text,enabled boolean);
CREATE TABLE public.canonical_role_permissions(role_key text,module_key text,permission_key text);
CREATE TABLE public.canonical_module_registry(module_key text primary key, active boolean, fr_label text, navigation_order int);
CREATE TABLE public.canonical_entitlement_registry(module_key text,entitlement_key text);
CREATE TABLE p6one_commercial.feature_catalog(feature_key text,entitlement_key text,availability text);
CREATE TABLE public.canonical_permission_registry(permission_key text primary key);
CREATE TABLE public.canonical_access_grants(organization_id uuid,user_id uuid,module_key text,
 permission_key text,scope_key text,scope_id uuid,effect text,starts_at timestamptz,
 ends_at timestamptz,revoked_at timestamptz);
CREATE TABLE public.platform_access_grants(organization_id uuid,user_id uuid,employee_id uuid,
 module_key text,action_keys text[],submodule_keys text[],effect text,status text,access_level text,
 permission_matrix jsonb,starts_at timestamptz,ends_at timestamptz,
 suspended_at timestamptz,archived_at timestamptz);
GRANT SELECT ON public.platform_access_grants TO authenticated;
CREATE FUNCTION public.current_hr_employee_id(uuid) RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT '99999999-0000-4000-8000-000000000001'::uuid $$;
CREATE TABLE public.project_projects(id uuid,organization_id uuid);
CREATE TABLE public.project_work_packages(LIKE public.project_projects);
CREATE TABLE public.external_organizations(LIKE public.project_projects, roles text[]);
CREATE TABLE public.commercial_documents(LIKE public.project_projects,document_type text);
CREATE TABLE public.commercial_opportunities(LIKE public.project_projects);
CREATE TABLE public.project_risks(LIKE public.project_projects);
CREATE TABLE public.project_audits(LIKE public.project_projects);
CREATE TABLE public.project_actions(LIKE public.project_projects);
CREATE TABLE public.project_deliverables(LIKE public.project_projects);
CREATE TABLE public.finance_billing_document_drafts(LIKE public.project_projects);
CREATE TABLE public.platform_document_catalog(LIKE public.project_projects);
CREATE TABLE public.document_versions(LIKE public.project_projects,document_id uuid);

CREATE OR REPLACE FUNCTION p6one_session_read.require_active(p_self boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  actor uuid := auth.uid();
  raw_session text := auth.jwt()->>'session_id';
  session_aal text;
BEGIN
  IF actor IS NULL OR auth.role() IS DISTINCT FROM 'authenticated'
     OR NOT EXISTS (SELECT FROM auth.users u WHERE u.id=actor AND u.deleted_at IS NULL
       AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF raw_session IS NULL OR NOT pg_input_is_valid(raw_session,'uuid') THEN
    RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501';
  END IF;
  SELECT s.aal::text INTO session_aal FROM auth.sessions s
    WHERE s.id=raw_session::uuid AND s.user_id=actor
      AND (s.not_after IS NULL OR s.not_after>statement_timestamp());
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE=CASE WHEN p_self THEN 'SESSION_REQUIRED' ELSE 'SESSION_REVOKED' END;
  END IF;
  IF (auth.jwt()->>'aal' = 'aal2' OR EXISTS (
        SELECT FROM auth.mfa_factors f WHERE f.user_id=actor AND f.status='verified'
     )) AND (auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' OR session_aal IS DISTINCT FROM 'aal2') THEN
    RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501';
  END IF;
  RETURN raw_session::uuid;
END $function$;

CREATE OR REPLACE FUNCTION public.is_platform_superadmin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
 SET row_security TO 'off'
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND coalesce(auth.jwt()->>'aal' = 'aal2', false)
    AND EXISTS (
      SELECT 1
      FROM auth.sessions AS session
      WHERE session.user_id = auth.uid()
        AND session.id::text = auth.jwt()->>'session_id'
        AND session.aal = 'aal2'
        AND (session.not_after IS NULL OR session.not_after > statement_timestamp())
    )
    AND EXISTS (
      SELECT 1
      FROM public.platform_superadmins AS platform_admin
      WHERE platform_admin.user_id = auth.uid()
        AND platform_admin.status = 'active'
        AND platform_admin.suspended_at IS NULL
        AND platform_admin.revoked_at IS NULL
        AND platform_admin.starts_at <= statement_timestamp()
        AND (platform_admin.ends_at IS NULL OR platform_admin.ends_at > statement_timestamp())
    )
$function$;

CREATE OR REPLACE FUNCTION public.current_organization_role(target_organization_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT CASE
    WHEN public.is_platform_superadmin() THEN 'platform_founder'
    ELSE (
      SELECT CASE lower(btrim(m.role))
        WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
        WHEN 'manager' THEN 'manager' WHEN 'member' THEN 'member'
        WHEN 'user' THEN 'member' WHEN 'external' THEN 'external' ELSE NULL END
      FROM public.organization_members m
      WHERE m.organization_id=target_organization_id AND m.user_id=auth.uid()
        AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
        AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
      LIMIT 1)
  END
$function$;

CREATE OR REPLACE FUNCTION public.has_organization_role(target_organization_id uuid, allowed_roles text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT public.is_platform_superadmin() OR COALESCE(
    public.current_organization_role(target_organization_id)=ANY(
      ARRAY(SELECT CASE lower(btrim(r))
        WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
        WHEN 'user' THEN 'member' ELSE lower(btrim(r)) END FROM unnest(COALESCE(allowed_roles,'{}'::text[])) r)),false)
$function$;

CREATE OR REPLACE FUNCTION public.p6one_authorization_decision(p_organization_id uuid, p_module_key text, p_permission_key text, p_scope_key text DEFAULT 'tenant'::text, p_scope_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
DECLARE
  v_user uuid:=auth.uid(); v_role text; v_plan_version uuid; v_has_grant boolean; v_has_deny boolean;
BEGIN
  IF v_user IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','FORBIDDEN','source','identity'); END IF;

  IF p_module_key = 'commerce' AND upper(p_permission_key) = 'EXPORT' THEN
    IF p_scope_key IS DISTINCT FROM 'reporting' OR p_scope_id IS DISTINCT FROM p_organization_id
       OR NOT coalesce(public.current_organization_role(p_organization_id) IN ('tenant_owner','tenant_admin','manager','member'),false)
       OR NOT public.p6one_authorize(p_organization_id, 'commerce', 'READ')
    THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','commerce_export_scope'); END IF;
    SELECT coalesce(bool_or(g.effect = 'allow' AND g.scope_key = 'reporting' AND g.scope_id = p_organization_id),false),
           coalesce(bool_or(g.effect = 'deny'),false)
      INTO v_has_grant,v_has_deny
      FROM public.canonical_access_grants AS g
      WHERE g.organization_id = p_organization_id AND g.user_id = v_user
        AND g.module_key = 'commerce' AND g.permission_key = 'EXPORT'
        AND ((g.scope_key = 'tenant' AND g.scope_id IS NULL)
          OR (g.scope_key = 'reporting' AND (g.scope_id IS NULL OR g.scope_id = p_organization_id)))
        AND g.revoked_at IS NULL AND g.starts_at <= statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp());
    RETURN jsonb_build_object('allowed',v_has_grant AND NOT v_has_deny,
      'code',CASE WHEN v_has_grant AND NOT v_has_deny THEN 'ALLOW' ELSE 'GRANT_DENIED' END,
      'source',CASE WHEN v_has_deny THEN 'explicit_deny' WHEN v_has_grant THEN 'grant' ELSE 'scope' END);
  END IF;
  IF public.is_platform_superadmin() THEN
    RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','platform_founder');
  END IF;
  v_role:=public.current_organization_role(p_organization_id);
  IF v_role IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','TENANT_DENIED','source','tenant_boundary'); END IF;
  SELECT s.plan_version_id INTO v_plan_version FROM public.platform_subscriptions s
    WHERE s.organization_id=p_organization_id AND s.is_current AND s.status IN ('trialing','active') LIMIT 1;
  IF v_plan_version IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.canonical_plan_entitlements e
    WHERE e.plan_version_id=v_plan_version AND e.entitlement_key='module.'||p_module_key AND e.enabled) THEN
    RETURN jsonb_build_object('allowed',false,'code','ENTITLEMENT_DENIED','source','plan');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.canonical_role_permissions rp
    WHERE rp.role_key=v_role AND rp.module_key=p_module_key AND rp.permission_key=upper(p_permission_key)) THEN
    RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','role');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())),
    EXISTS(SELECT 1 FROM public.canonical_access_grants g WHERE g.organization_id=p_organization_id
      AND g.user_id=v_user AND g.module_key=p_module_key AND g.permission_key=upper(p_permission_key)
      AND g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)
      AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
      AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())) INTO v_has_deny,v_has_grant;
  IF v_has_deny THEN RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny'); END IF;
  IF p_scope_key<>'tenant' AND p_scope_id IS NOT NULL AND NOT v_has_grant THEN
    RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
  END IF;
  RETURN jsonb_build_object('allowed',true,'code','ALLOW','source',CASE WHEN v_has_grant THEN 'grant' ELSE 'role' END);
END $function$;

CREATE OR REPLACE FUNCTION public.p6one_authorize(p_organization_id uuid, p_module_key text, p_permission_key text, p_scope_key text DEFAULT 'tenant'::text, p_scope_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT COALESCE((public.p6one_authorization_decision($1,$2,$3,$4,$5)->>'allowed')::boolean,false)
$function$;

CREATE OR REPLACE FUNCTION p6one_finance_period.scope_allowed(p_org uuid, p_scope text, p_action text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO 'pg_catalog'
AS $function$
 WITH matching AS (
  SELECT g.effect, g.submodule_keys,
         lower(btrim(coalesce(
           CASE jsonb_typeof(entry.value) WHEN 'string' THEN entry.value #>> '{}' WHEN 'object' THEN entry.value->>'level' END,
           g.access_level))) AS access_level
  FROM public.platform_access_grants g
  LEFT JOIN LATERAL (
   SELECT value FROM jsonb_each(CASE WHEN jsonb_typeof(g.permission_matrix)='object' THEN g.permission_matrix ELSE '{}'::jsonb END)
   WHERE lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g'))=p_scope
   ORDER BY key LIMIT 1
  ) entry ON true
  WHERE g.organization_id=p_org AND g.module_key='finance'
    AND (g.user_id=auth.uid() OR g.employee_id=public.current_hr_employee_id(p_org))
    AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
      SELECT FROM unnest(g.submodule_keys) key WHERE lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g'))=p_scope))
    AND EXISTS (SELECT FROM unnest(g.action_keys) action WHERE lower(btrim(action))=p_action)
    AND g.status='active' AND g.suspended_at IS NULL AND g.archived_at IS NULL
    AND g.starts_at<=clock_timestamp() AND (g.ends_at IS NULL OR g.ends_at>clock_timestamp())
 )
 SELECT NOT coalesce(bool_or(effect='deny'),false) AND coalesce(bool_or(
    effect='allow' AND access_level IN ('edit','admin') AND cardinality(submodule_keys)>0
    AND NOT EXISTS (SELECT FROM unnest(submodule_keys) key WHERE
      coalesce(lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g')),'') NOT IN ('finance.margins','finance.billing'))),false)
 FROM matching;
$function$;

CREATE OR REPLACE FUNCTION p6one_commercial.feature_entitled(p_org uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'p6one_commercial'
 SET row_security TO 'off'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (public.current_organization_role(p_org) IS NOT NULL OR public.is_platform_superadmin()) AND EXISTS(
 SELECT 1 FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id WHERE s.organization_id=p_org AND s.is_current AND s.status IN ('active','trialing') AND (
 EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v.id AND e.entitlement_key=p_key AND e.enabled)
 OR (v.version<=2 AND p_key='feature.quality_advanced' AND EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v.id AND e.entitlement_key='module.quality' AND e.enabled))));
$function$;

REVOKE ALL ON FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid),
 public.p6one_authorize(uuid,text,text,text,uuid),public.current_organization_role(uuid),
 public.has_organization_role(uuid,text[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6one_authorization_decision(uuid,text,text,text,uuid),
 public.p6one_authorize(uuid,text,text,text,uuid),public.current_organization_role(uuid),
 public.has_organization_role(uuid,text[]) TO authenticated;

INSERT INTO public.organizations VALUES
 ('d3600000-0000-4000-8001-000000000000','asteria-industries'),
 ('d3600000-0000-4000-8002-000000000000','nexa-conseil'),
 ('d3600000-0000-4000-8003-000000000000','orion-freelance'),
 ('d3600000-0000-4000-8004-000000000000','customer-fixture');
INSERT INTO auth.users(id) VALUES
 ('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','aal2',NULL),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','aal2',NULL);
INSERT INTO public.platform_superadmins(user_id,status,starts_at) VALUES
 ('20000000-0000-4000-8000-000000000001','active',statement_timestamp());
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 SELECT id,'20000000-0000-4000-8000-000000000001','admin','active',statement_timestamp()
 FROM public.organizations WHERE slug<>'customer-fixture';
INSERT INTO public.organization_members(organization_id,user_id,role,status,starts_at)
 SELECT id,'20000000-0000-4000-8000-000000000002','member','active',statement_timestamp()
 FROM public.organizations WHERE slug='nexa-conseil';
INSERT INTO public.canonical_module_registry(module_key,active) VALUES ('finance',true),('projects',true),
 ('commerce',true),('documents',true),('admin',true),('disabled',false);
INSERT INTO public.canonical_permission_registry VALUES ('ADMIN'),('APPROVE'),('EXPORT'),
 ('READ'),('SHARE'),('VALIDATE'),('WRITE');
INSERT INTO public.platform_subscriptions VALUES
 ('d3600000-0000-4000-8002-000000000000','40000000-0000-4000-8000-000000000001',true,'active');
INSERT INTO public.canonical_plan_entitlements VALUES ('40000000-0000-4000-8000-000000000001','module.finance',true);
INSERT INTO public.canonical_role_permissions VALUES ('member','finance','READ');
INSERT INTO public.project_projects VALUES
 ('50000000-0000-4000-8000-000000000003','d3600000-0000-4000-8003-000000000000'),
 ('50000000-0000-4000-8000-000000000004','d3600000-0000-4000-8004-000000000000');
INSERT INTO public.external_organizations VALUES
 ('60000000-0000-4000-8000-000000000003','d3600000-0000-4000-8003-000000000000',ARRAY['client']);
INSERT INTO public.commercial_documents VALUES
 ('70000000-0000-4000-8000-000000000003','d3600000-0000-4000-8003-000000000000','order');
INSERT INTO public.finance_billing_document_drafts VALUES
 ('80000000-0000-4000-8000-000000000003','d3600000-0000-4000-8003-000000000000');

-- One representative RLS consumer and its actual DML as an authenticated role.
CREATE TABLE public.fixture_finance_event(id int, organization_id uuid, project_id uuid);
ALTER TABLE public.fixture_finance_event ENABLE ROW LEVEL SECURITY;
GRANT INSERT,SELECT ON public.fixture_finance_event TO authenticated;
CREATE POLICY read_event ON public.fixture_finance_event FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'finance','READ','project',project_id));
CREATE POLICY write_event ON public.fixture_finance_event FOR INSERT TO authenticated
 WITH CHECK (public.p6one_authorize(organization_id,'finance','WRITE','project',project_id));
\ir founder-v51-canonical-authority.sql

SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal = 'aal2';
SET ROLE authenticated;
DO $proof$
DECLARE
 v_tenant uuid;
 v_action text;
 v_orion uuid := 'd3600000-0000-4000-8003-000000000000';
 v_customer uuid := 'd3600000-0000-4000-8004-000000000000';
BEGIN
 IF public.current_organization_role(NULL) IS DISTINCT FROM 'platform_founder' THEN
   RAISE EXCEPTION 'Platform identity was lost';
 END IF;
 FOREACH v_tenant IN ARRAY ARRAY[
  'd3600000-0000-4000-8001-000000000000'::uuid,
  'd3600000-0000-4000-8002-000000000000'::uuid,v_orion]
 LOOP
   IF public.current_organization_role(v_tenant) IS DISTINCT FROM 'tenant_admin'
      OR NOT public.has_organization_role(v_tenant,ARRAY['admin']) THEN
     RAISE EXCEPTION 'Real tenant role missing: %',v_tenant;
   END IF;
   FOREACH v_action IN ARRAY ARRAY['ADMIN','APPROVE','EXPORT','READ','SHARE','VALIDATE','WRITE'] LOOP
     IF public.p6one_authorization_decision(v_tenant,'finance',v_action)->>'source'
         IS DISTINCT FROM 'founder_demo_tenant' THEN
       RAISE EXCEPTION 'Missing catalogued entitlement: % / %',v_tenant,v_action;
     END IF;
   END LOOP;
 END LOOP;
 IF NOT p6one_commercial.feature_entitled(v_orion,'module.finance')
    OR NOT public.p6one_authorize(v_orion,'ai','READ')
    OR public.p6one_authorize(v_customer,'ai','READ')
    OR p6one_commercial.feature_entitled(v_customer,'module.finance')
    OR p6one_commercial.feature_entitled(v_orion,'feature.unregistered')
    OR NOT public.p6one_authorize(v_orion,'admin','ADMIN')
    OR NOT public.p6one_authorize(v_orion,'admin','ADMIN','administration')
    OR NOT public.p6one_authorize(v_orion,'projects','WRITE','portefeuille projets','50000000-0000-4000-8000-000000000003')
    OR NOT public.p6one_authorize(v_orion,'finance','APPROVE','finance.billing')
    OR NOT public.p6one_authorize(v_orion,'finance','READ','document','80000000-0000-4000-8000-000000000003')
    OR NOT public.p6one_authorize(v_orion,'commerce','READ','contract','70000000-0000-4000-8000-000000000003')
    OR NOT public.p6one_authorize(v_orion,'commerce','READ','client','60000000-0000-4000-8000-000000000003')
    OR NOT public.p6one_authorize(v_orion,'commerce','EXPORT','reporting',v_orion)
    OR NOT p6one_finance_period.scope_allowed(v_orion,'finance.margins','edit') THEN
   RAISE EXCEPTION 'Business/object/submodule authorization missing';
 END IF;
 IF public.p6one_authorize(v_customer,'finance','READ')
    OR public.has_organization_role(v_customer,ARRAY['admin'])
    OR public.p6one_authorize(v_orion,'finance','READ','project','50000000-0000-4000-8000-000000000004')
    OR public.p6one_authorize(v_orion,'projects','READ','portefeuille projets','50000000-0000-4000-8000-000000000004')
    OR public.p6one_authorize(v_orion,'finance','READ','project')
    OR public.p6one_authorize(v_orion,'finance','READ','finance.unregistered')
    OR public.p6one_authorize(v_orion,'finance','CREATE')
    OR public.p6one_authorize(v_orion,'disabled','READ') THEN
   RAISE EXCEPTION 'Object, tenant or catalogue boundary';
 END IF;
 INSERT INTO public.fixture_finance_event VALUES
 (1,v_orion,'50000000-0000-4000-8000-000000000003');
 IF NOT EXISTS (SELECT FROM public.fixture_finance_event WHERE id=1) THEN
   RAISE EXCEPTION 'RLS read after authorized write failed';
 END IF;
 BEGIN
   INSERT INTO public.fixture_finance_event VALUES
   (2,v_orion,'50000000-0000-4000-8000-000000000004');
   RAISE EXCEPTION 'Cross-tenant object inserted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END
$proof$;

RESET ROLE;
\ir founder-v52-internal-feature-catalog.test.pg.sql
SET ROLE authenticated;
SET fixture.aal = 'aal1';
DO $proof$ BEGIN
 IF public.current_organization_role('d3600000-0000-4000-8003-000000000000') IS NOT NULL
    OR public.p6one_authorize('d3600000-0000-4000-8003-000000000000','finance','WRITE')
 THEN RAISE EXCEPTION 'AAL1 authorization'; END IF;
END $proof$;
SET fixture.aal = 'aal2';
SET fixture.iss = 'https://unrelated.supabase.co/auth/v1';
DO $proof$ BEGIN
 IF public.p6one_authorize('d3600000-0000-4000-8003-000000000000','finance','WRITE')
 THEN RAISE EXCEPTION 'Wrong issuer authorization'; END IF;
END $proof$;
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
DO $proof$ BEGIN
 IF public.p6one_authorize('d3600000-0000-4000-8003-000000000000','finance','WRITE')
 THEN RAISE EXCEPTION 'Session owned by another user'; END IF;
END $proof$;
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
DO $proof$
DECLARE org uuid := 'd3600000-0000-4000-8002-000000000000';
BEGIN
 IF public.p6one_authorization_decision(org,'finance','READ')->>'source' IS DISTINCT FROM 'role'
    OR public.p6one_authorize(org,'finance','APPROVE')
    OR public.p6one_authorize(org,'admin','ADMIN') THEN
   RAISE EXCEPTION 'Ordinary actor compatibility or privilege escalation';
 END IF;
END $proof$;
RESET ROLE;

INSERT INTO public.canonical_access_grants
 VALUES ('d3600000-0000-4000-8003-000000000000','20000000-0000-4000-8000-000000000001',
 'finance','WRITE','project','50000000-0000-4000-8000-000000000003','deny',statement_timestamp(),null,null);
INSERT INTO public.platform_access_grants(organization_id,employee_id,module_key,action_keys,
 submodule_keys,effect,status,starts_at)
 VALUES ('d3600000-0000-4000-8003-000000000000','99999999-0000-4000-8000-000000000001',
 'finance',ARRAY['issue'],ARRAY['finance.billing'],'deny','active',statement_timestamp());
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $proof$
DECLARE org uuid := 'd3600000-0000-4000-8003-000000000000';
BEGIN
 IF public.p6one_authorize(org,'finance','WRITE','project','50000000-0000-4000-8000-000000000003')
    OR public.p6one_authorize(org,'finance','APPROVE','finance.billing')
    OR NOT public.p6one_authorize(org,'finance','APPROVE','finance.margins') THEN
   RAISE EXCEPTION 'Explicit object or submodule veto';
 END IF;
 IF EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='p6one_verified_tenant_admin' AND p.proname='demo_business_decision'
    AND has_function_privilege('authenticated',p.oid,'EXECUTE'))
    OR has_function_privilege('anon','public.p6one_authorization_decision(uuid,text,text,text,uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'Private authority implementation exposed';
 END IF;
END $proof$;
RESET ROLE;
UPDATE public.organization_members SET suspended_at=statement_timestamp()
 WHERE organization_id='d3600000-0000-4000-8003-000000000000'
   AND user_id='20000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $proof$ BEGIN
 IF public.p6one_authorize('d3600000-0000-4000-8003-000000000000','finance','READ')
 THEN RAISE EXCEPTION 'Suspended tenant membership authorized'; END IF;
END $proof$;
RESET ROLE;

\ir founder-v51-canonical-authority-rollback.sql
DO $proof$ BEGIN
 IF md5(pg_get_functiondef('public.current_organization_role(uuid)'::regprocedure)) <> 'ec5c2e54f87ded4897a6fa3c56c008d1'
    OR md5(pg_get_functiondef('public.has_organization_role(uuid,text[])'::regprocedure)) <> '71fcfe64e58415c0224ae45aa31c4bd5'
    OR md5(pg_get_functiondef('public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)) <> 'b2b5a7b6699c87517b141dae70776162'
    OR md5(pg_get_functiondef('p6one_finance_period.scope_allowed(uuid,text,text)'::regprocedure)) <> '46a7d2263c2421515bedc1f818df7019'
    OR md5(pg_get_functiondef('p6one_commercial.feature_entitled(uuid,text)'::regprocedure)) <> '3302cbc099676a0ec134ec6fa96c7268'
    OR EXISTS (SELECT FROM public.canonical_module_registry WHERE module_key='ai')
    OR NOT EXISTS (SELECT FROM public.fixture_finance_event WHERE id=1)
    OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.fixture_finance_event'::regclass)
 THEN RAISE EXCEPTION 'Rollback mismatch %', jsonb_build_object('role',md5(pg_get_functiondef('public.current_organization_role(uuid)'::regprocedure)),'has_role',md5(pg_get_functiondef('public.has_organization_role(uuid,text[])'::regprocedure)),'decision',md5(pg_get_functiondef('public.p6one_authorization_decision(uuid,text,text,text,uuid)'::regprocedure)),'scope',md5(pg_get_functiondef('p6one_finance_period.scope_allowed(uuid,text,text)'::regprocedure)),'license',md5(pg_get_functiondef('p6one_commercial.feature_entitled(uuid,text)'::regprocedure)),'ai',(SELECT count(*) FROM public.canonical_module_registry WHERE module_key='ai'),'events',(SELECT count(*) FROM public.fixture_finance_event)); END IF;
END $proof$;
\echo FOUNDER_V51_CANONICAL_AUTHORITY_PASS
