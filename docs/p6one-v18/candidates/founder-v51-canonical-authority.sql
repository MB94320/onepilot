-- V5.1 candidate for independent review. Apply only to Supabase DEMO rstazhtzkfftspusooqc.
BEGIN;
SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('public.current_organization_role(uuid)', 'ec5c2e54f87ded4897a6fa3c56c008d1'),
     ('public.has_organization_role(uuid,text[])', '71fcfe64e58415c0224ae45aa31c4bd5'),
     ('public.p6one_authorization_decision(uuid,text,text,text,uuid)', 'b2b5a7b6699c87517b141dae70776162'),
     ('p6one_session_read.require_active(boolean)', 'd6688b70b55cd90fec3c09608a46d52b')
     ,('p6one_finance_period.scope_allowed(uuid,text,text)', '46a7d2263c2421515bedc1f818df7019')
     ,('p6one_commercial.feature_entitled(uuid,text)', '3302cbc099676a0ec134ec6fa96c7268')
   ) AS pinned(signature, hash)
   WHERE md5(pg_get_functiondef(to_regprocedure(pinned.signature))) IS DISTINCT FROM pinned.hash
 ) THEN
   RAISE EXCEPTION 'V51_AUTHORITY_BASELINE_MISMATCH';
 END IF;
 IF (SELECT count(*) FROM public.organizations o JOIN (VALUES
   ('d3600000-0000-4000-8001-000000000000'::uuid, 'asteria-industries'),
   ('d3600000-0000-4000-8002-000000000000'::uuid, 'nexa-conseil'),
   ('d3600000-0000-4000-8003-000000000000'::uuid, 'orion-freelance')
 ) AS allowed(id, slug) ON (o.id, o.slug) = (allowed.id, allowed.slug)) <> 3 THEN
   RAISE EXCEPTION 'V51_DEMO_TENANT_CATALOG_MISMATCH';
 END IF;
 IF EXISTS (SELECT FROM public.canonical_module_registry WHERE module_key='ai') THEN
   RAISE EXCEPTION 'V51_AI_MODULE_ALREADY_REGISTERED';
 END IF;
END
$preflight$;

-- The existing P6ONE AI route already requests this module key.
-- Register it without adding roles, sales entitlements or provider credits.
INSERT INTO public.canonical_module_registry(module_key,fr_label,navigation_order,active)
VALUES ('ai','P6ONE AI',85,true);

CREATE FUNCTION p6one_verified_tenant_admin.demo_business_tenant(p_tenant uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $fn$
 SELECT auth.jwt()->>'iss' IS NOT DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
    AND auth.jwt()->>'role' IS NOT DISTINCT FROM 'authenticated'
    AND EXISTS (
      SELECT FROM public.organizations o JOIN (VALUES
        ('d3600000-0000-4000-8001-000000000000'::uuid, 'asteria-industries'),
        ('d3600000-0000-4000-8002-000000000000'::uuid, 'nexa-conseil'),
        ('d3600000-0000-4000-8003-000000000000'::uuid, 'orion-freelance')
      ) AS allowed(id, slug) ON (o.id, o.slug) = (allowed.id, allowed.slug)
      WHERE o.id = p_tenant
    )
$fn$;

-- Identify the authenticated platform principal even during step-up, so it
-- cannot select the ordinary membership pipeline to evade the stronger check.
CREATE FUNCTION p6one_verified_tenant_admin.active_platform_principal()
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $fn$
 SELECT EXISTS (
   SELECT FROM public.platform_superadmins a
   WHERE a.user_id = auth.uid() AND a.status = 'active'
     AND a.suspended_at IS NULL AND a.revoked_at IS NULL
     AND a.starts_at <= statement_timestamp()
     AND (a.ends_at IS NULL OR a.ends_at > statement_timestamp())
 )
$fn$;

CREATE FUNCTION p6one_verified_tenant_admin.demo_business_role(p_tenant uuid)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = pg_catalog AS $fn$
DECLARE
 v_role text;
BEGIN
 IF NOT p6one_verified_tenant_admin.demo_business_tenant(p_tenant)
    OR public.is_platform_superadmin() IS DISTINCT FROM true
    OR p6one_session_read.require_active(true) IS NULL THEN
   RETURN NULL;
 END IF;
 SELECT CASE lower(btrim(m.role::text))
        WHEN 'owner' THEN 'tenant_owner'
        WHEN 'admin' THEN 'tenant_admin'
        END
   INTO STRICT v_role
 FROM public.organization_members m
 WHERE m.organization_id = p_tenant AND m.user_id = auth.uid()
   AND m.status = 'active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND m.starts_at <= statement_timestamp()
   AND (m.ends_at IS NULL OR m.ends_at > statement_timestamp());
 RETURN v_role;
EXCEPTION WHEN no_data_found OR too_many_rows OR insufficient_privilege THEN
 RETURN NULL;
END
$fn$;

REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_business_tenant(uuid),
  p6one_verified_tenant_admin.active_platform_principal(),
  p6one_verified_tenant_admin.demo_business_role(uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.current_organization_role(target_organization_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $fn$
 SELECT CASE
   WHEN target_organization_id IS NULL AND public.is_platform_superadmin()
     THEN 'platform_founder'
   WHEN p6one_verified_tenant_admin.active_platform_principal()
     THEN p6one_verified_tenant_admin.demo_business_role(target_organization_id)
   ELSE (
     SELECT CASE lower(btrim(m.role))
       WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
       WHEN 'manager' THEN 'manager' WHEN 'member' THEN 'member'
       WHEN 'user' THEN 'member' WHEN 'external' THEN 'external' END
     FROM public.organization_members m
     WHERE m.organization_id=target_organization_id AND m.user_id=auth.uid()
       AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
       AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
     LIMIT 1
   )
 END
$fn$;

CREATE OR REPLACE FUNCTION public.has_organization_role(target_organization_id uuid, allowed_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $fn$
 SELECT COALESCE(public.current_organization_role(target_organization_id) = ANY(
   ARRAY(SELECT CASE lower(btrim(r))
     WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin'
     WHEN 'user' THEN 'member' ELSE lower(btrim(r)) END
   FROM unnest(COALESCE(allowed_roles,'{}'::text[])) r)
 ), false)
$fn$;

-- Scope membership is proved from canonical objects, never from a caller
-- supplied identifier alone. Reporting and planning have explicit tenant
-- and project variants; archived object rules remain in business commands.
CREATE FUNCTION p6one_verified_tenant_admin.demo_scope_belongs(
 p_tenant uuid, p_module text, p_scope text, p_object uuid
) RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $fn$
 SELECT coalesce(CASE p_scope
   WHEN 'tenant' THEN p_object IS NULL OR p_object = p_tenant
   WHEN 'reporting' THEN p_object = p_tenant
   WHEN 'project' THEN EXISTS (SELECT FROM public.project_projects WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'lot' THEN EXISTS (SELECT FROM public.project_work_packages WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'client' THEN EXISTS (SELECT FROM public.external_organizations
      WHERE id=p_object AND organization_id=p_tenant AND 'client'=ANY(roles))
   WHEN 'supplier' THEN EXISTS (SELECT FROM public.external_organizations
      WHERE id=p_object AND organization_id=p_tenant AND 'supplier'=ANY(roles))
   WHEN 'contract' THEN EXISTS (SELECT FROM public.commercial_documents
      WHERE id=p_object AND organization_id=p_tenant AND document_type IN ('order','contract'))
   WHEN 'presale_offer' THEN p_module='commerce' AND EXISTS (SELECT FROM public.commercial_documents
      WHERE id=p_object AND organization_id=p_tenant AND document_type='quote')
   WHEN 'opportunity' THEN EXISTS (SELECT FROM public.commercial_opportunities WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'risk' THEN EXISTS (SELECT FROM public.project_risks WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'audit' THEN EXISTS (SELECT FROM public.project_audits WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'action' THEN EXISTS (SELECT FROM public.project_actions WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'deliverable' THEN EXISTS (SELECT FROM public.project_deliverables WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'document' THEN CASE p_module
     WHEN 'finance' THEN EXISTS (SELECT FROM public.finance_billing_document_drafts WHERE id=p_object AND organization_id=p_tenant)
     WHEN 'documents' THEN EXISTS (SELECT FROM public.platform_document_catalog WHERE id=p_object AND organization_id=p_tenant)
       OR EXISTS (SELECT FROM public.document_versions v JOIN public.platform_document_catalog d
          ON d.id=v.document_id AND d.organization_id=v.organization_id
          WHERE v.id=p_object AND v.organization_id=p_tenant)
     ELSE false END
   WHEN 'planning' THEN EXISTS (SELECT FROM public.project_projects WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'budget' THEN EXISTS (SELECT FROM public.project_projects WHERE id=p_object AND organization_id=p_tenant)
   WHEN 'cost' THEN EXISTS (SELECT FROM public.project_projects WHERE id=p_object AND organization_id=p_tenant)
   ELSE false END, false)
$fn$;

REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_scope_belongs(uuid,text,text,uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_verified_tenant_admin.demo_business_decision(
 p_tenant uuid, p_module text, p_permission text, p_scope text, p_object uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = pg_catalog AS $fn$
DECLARE
 v_actor uuid := auth.uid();
 v_employee uuid;
 v_now timestamptz := statement_timestamp();
 v_submodule text;
 v_object_scope text;
 v_actions text[];
BEGIN
 IF p6one_verified_tenant_admin.demo_business_role(p_tenant) IS NULL THEN
   RETURN jsonb_build_object('allowed',false,'code','TENANT_DENIED','source','tenant_boundary');
 END IF;
 IF NOT EXISTS (SELECT FROM public.canonical_module_registry WHERE module_key=p_module AND active)
    OR NOT EXISTS (SELECT FROM public.canonical_permission_registry WHERE permission_key=p_permission) THEN
   RETURN jsonb_build_object('allowed',false,'code','ROLE_DENIED','source','catalog');
 END IF;

 SELECT route.submodule, CASE WHEN p_object IS NULL THEN 'tenant' ELSE route.object_scope END
   INTO v_submodule,v_object_scope FROM (VALUES
     ('finance','finance.overview', 'project'), ('finance','finance.margins', 'project'),
     ('finance','finance.billing', 'document'), ('finance','finance.cash', 'project'),
     ('finance','finance.collections', 'project'), ('finance','finance.expenses', 'project'),
     ('admin','administration',NULL), ('documents','catalogue','document'),
     ('quality','quality.audits','audit'), ('projects','portefeuille projets','project'),
     ('commerce','avant-vente','presale_offer'), ('commerce','commandes','contract'),
     ('pilotage','accès & partage',NULL), ('pilotage','tableau de bord',NULL),
     ('pilotage','objectifs',NULL), ('pilotage','rapports',NULL),
     ('resources','temps & activités','project'), ('resources','ressources',NULL),
     ('resources','absences & congés',NULL), ('resources','charge','project')
   ) AS route(module_key,submodule,object_scope)
   WHERE route.module_key=p_module AND route.submodule=p_scope;
 IF v_submodule IS NULL THEN v_object_scope := p_scope; END IF;
 IF NOT p6one_verified_tenant_admin.demo_scope_belongs(p_tenant,p_module,v_object_scope,p_object) THEN
   RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
 END IF;
 IF p_module='commerce' AND p_permission='EXPORT'
    AND (p_scope IS DISTINCT FROM 'reporting' OR p_object IS DISTINCT FROM p_tenant) THEN
   RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','commerce_export_scope');
 END IF;

 -- Keep explicit denials for the same action and the object's visibility.
 -- For coarse consumers without a submodule, a matching scoped veto is
 -- conservatively retained, since the decision cannot project out rows.
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=p_module
     AND g.permission_key IN (p_permission,'READ')
     AND g.effect='deny' AND g.revoked_at IS NULL AND g.starts_at<=v_now
     AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
       OR (g.scope_key=v_object_scope AND (g.scope_id IS NULL OR g.scope_id=p_object))
       OR (v_object_scope='tenant' AND g.scope_key<>'tenant'))
 ) THEN
   RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny');
 END IF;

 v_employee := public.current_hr_employee_id(p_tenant);
 v_actions := CASE p_permission
   WHEN 'READ' THEN ARRAY['view','read']
   WHEN 'WRITE' THEN ARRAY['create','edit','write','update','archive','restore','delete']
   WHEN 'VALIDATE' THEN ARRAY['validate']
   WHEN 'APPROVE' THEN ARRAY['approve','issue']
   WHEN 'EXPORT' THEN ARRAY['export','copy']
   WHEN 'SHARE' THEN ARRAY['share']
   WHEN 'ADMIN' THEN ARRAY['admin']
 END || ARRAY['view','read'];
 IF EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND (g.user_id=v_actor OR g.employee_id=v_employee)
     AND lower(btrim(g.module_key))=p_module AND lower(btrim(g.effect))='deny'
     AND lower(btrim(coalesce(g.status,'active'))) IN ('active','actif','enabled')
     AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=v_now) AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND (v_submodule IS NULL OR coalesce(cardinality(g.submodule_keys),0)=0
       OR EXISTS (SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))=v_submodule))
     AND (coalesce(cardinality(g.action_keys),0)=0
       OR EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k))=ANY(v_actions)))
 ) THEN
   RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','explicit_deny');
 END IF;

 -- The internal entitlement is resolved at authorization time and creates
 -- no subscription, billing record, grant row or permission code.
 RETURN jsonb_build_object('allowed',true,'code','ALLOW','source','founder_demo_tenant');
END
$fn$;

REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_business_decision(uuid,text,text,text,uuid)
 FROM PUBLIC, anon, authenticated, service_role;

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

  IF p6one_verified_tenant_admin.active_platform_principal() THEN
    RETURN p6one_verified_tenant_admin.demo_business_decision(
      p_organization_id,p_module_key,upper(p_permission_key),p_scope_key,p_scope_id);
  END IF;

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
 SELECT CASE WHEN public.is_platform_superadmin() THEN
   coalesce(public.p6one_authorization_decision(p_org,'finance',
     CASE p_action WHEN 'view' THEN 'READ' WHEN 'create' THEN 'WRITE' WHEN 'edit' THEN 'WRITE' END,
     p_scope,NULL)->>'source' = 'founder_demo_tenant',false)
 ELSE NOT coalesce(bool_or(effect='deny'),false) AND coalesce(bool_or(
    effect='allow' AND access_level IN ('edit','admin') AND cardinality(submodule_keys)>0
    AND NOT EXISTS (SELECT FROM unnest(submodule_keys) key WHERE
      coalesce(lower(regexp_replace(key,'^[[:space:]]+|[[:space:]]+$','','g')),'') NOT IN ('finance.margins','finance.billing'))),false)
 END FROM matching;
$function$;

CREATE OR REPLACE FUNCTION p6one_commercial.feature_entitled(p_org uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'p6one_commercial'
 SET row_security TO 'off'
AS $function$
 SELECT CASE WHEN p6one_verified_tenant_admin.active_platform_principal() THEN
    p6one_verified_tenant_admin.demo_business_role(p_org) IS NOT NULL AND
    CASE WHEN left(p_key,7)='module.' THEN EXISTS (
      SELECT FROM public.canonical_module_registry m
      WHERE m.active AND m.module_key=substring(p_key from 8)
    ) ELSE EXISTS (
      SELECT FROM public.canonical_plan_entitlements e
      WHERE e.enabled AND e.entitlement_key=p_key AND left(p_key,8)='feature.'
    ) END
 ELSE auth.uid() IS NOT NULL AND public.current_organization_role(p_org) IS NOT NULL AND EXISTS(
 SELECT 1 FROM public.platform_subscriptions s JOIN public.platform_plan_versions v ON v.id=s.plan_version_id WHERE s.organization_id=p_org AND s.is_current AND s.status IN ('active','trialing') AND (
 EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v.id AND e.entitlement_key=p_key AND e.enabled)
 OR (v.version<=2 AND p_key='feature.quality_advanced' AND EXISTS(SELECT 1 FROM public.canonical_plan_entitlements e WHERE e.plan_version_id=v.id AND e.entitlement_key='module.quality' AND e.enabled)))) END;
$function$;
COMMIT;
