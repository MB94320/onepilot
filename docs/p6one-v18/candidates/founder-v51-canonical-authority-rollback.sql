BEGIN;
SET LOCAL lock_timeout = '3s';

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

DROP FUNCTION p6one_verified_tenant_admin.demo_business_decision(uuid,text,text,text,uuid);
DROP FUNCTION p6one_verified_tenant_admin.demo_scope_belongs(uuid,text,text,uuid);
DROP FUNCTION p6one_verified_tenant_admin.demo_business_role(uuid);
DROP FUNCTION p6one_verified_tenant_admin.active_platform_principal();
DROP FUNCTION p6one_verified_tenant_admin.demo_business_tenant(uuid);
-- Preserve later delegation or entitlement records if commercial AI has since been configured.
DELETE FROM public.canonical_module_registry m
 WHERE m.module_key='ai' AND m.fr_label='P6ONE AI' AND m.navigation_order=85
   AND NOT EXISTS (SELECT FROM public.canonical_access_grants WHERE module_key=m.module_key)
   AND NOT EXISTS (SELECT FROM public.canonical_role_permissions WHERE module_key=m.module_key)
   AND NOT EXISTS (SELECT FROM public.canonical_entitlement_registry WHERE module_key=m.module_key);
COMMIT;
