-- DEMO candidate. Resolve a tenant authority explicitly from the already
-- attested active membership. Legacy platform identity and decisions are
-- deliberately kept separate. A consuming read must bind the decision to its
-- canonical objects and retain RLS, ownership and workflow checks. This
-- package supplies the explicit mode and decision only. Consumers need a
-- separate qualified binding to replace legacy read behavior.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_verified_tenant_admin.founder_role(uuid)') IS NULL
 OR to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL
 OR to_regprocedure('public.current_hr_employee_id(uuid)') IS NULL
 OR to_regprocedure('p6one_finance_period.scope_allowed(uuid,text,text)') IS NULL
 THEN RAISE EXCEPTION 'DEMO_TENANT_AUTHORITY_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_verified_tenant_admin.demo_founder_subject_role(p_tenant uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER STABLE SET search_path=pg_catalog AS $body$
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
   OR auth.jwt()->>'role' IS DISTINCT FROM 'authenticated'
   OR NOT EXISTS(
     SELECT FROM public.organizations o JOIN (VALUES
       ('d3600000-0000-4000-8001-000000000000'::uuid,'asteria-industries'),
       ('d3600000-0000-4000-8002-000000000000'::uuid,'nexa-conseil'),
       ('d3600000-0000-4000-8003-000000000000'::uuid,'orion-freelance')
     ) exact(id,slug) ON exact.id=o.id AND exact.slug=o.slug WHERE o.id=p_tenant
   )
 THEN RETURN NULL; END IF;
 -- Canonical role: real, unique, active owner/admin, plan entitlement,
 -- existing ADMIN deny and active Founder AAL2 checks inside the attestation.
 RETURN p6one_verified_tenant_admin.founder_role(p_tenant);
END
$body$;
REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_founder_subject_role(uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_verified_tenant_admin.demo_founder_read_allowed(
 p_tenant uuid,p_role text,p_module text,p_submodule text,p_scope_key text,p_scope_id uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER STABLE SET search_path=pg_catalog AS $body$
DECLARE
 v_actor uuid:=auth.uid();
 v_employee uuid;
 v_now timestamptz:=statement_timestamp();
BEGIN
 IF v_actor IS NULL OR p_role IS NULL OR p_role NOT IN ('tenant_owner','tenant_admin')
    OR p_module IS NULL OR p_module !~ '^[a-z][a-z0-9_]{1,39}$' OR p_scope_key IS NULL
    OR (p_scope_key='tenant' AND p_scope_id IS NOT NULL AND p_scope_id<>p_tenant)
    OR (p_scope_key<>'tenant' AND p_scope_id IS NULL)
    OR p6one_commercial.feature_entitled(p_tenant,'module.'||p_module) IS NOT TRUE
    OR NOT EXISTS (SELECT FROM public.canonical_role_permissions rp
      WHERE rp.role_key=p_role AND rp.module_key=p_module AND rp.permission_key='READ')
 THEN RETURN false; END IF;

 v_employee:=public.current_hr_employee_id(p_tenant);
 IF p_submodule IS NOT NULL THEN
   IF p_module<>'finance' OR p_submodule NOT IN (
     'finance.overview','finance.margins','finance.billing',
     'finance.cash','finance.collections','finance.expenses'
   ) OR p6one_finance_period.scope_allowed(p_tenant,p_submodule,'view') IS NOT TRUE
   OR NOT EXISTS (
     SELECT FROM public.platform_access_grants g
     WHERE g.organization_id=p_tenant AND (g.user_id=v_actor OR g.employee_id=v_employee)
       AND lower(btrim(g.module_key))=p_module AND lower(btrim(g.effect))='allow'
       AND lower(btrim(coalesce(g.status,'active'))) IN ('active','actif','enabled')
       AND g.archived_at IS NULL AND g.suspended_at IS NULL
       AND (g.starts_at IS NULL OR g.starts_at<=v_now) AND (g.ends_at IS NULL OR g.ends_at>v_now)
       AND EXISTS (SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))=p_submodule)
       AND EXISTS (SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k))='view')
   ) THEN RETURN false; END IF;
 END IF;
 IF p_scope_key<>'tenant' THEN
   -- Keep this consumer contract intentionally limited to known business
   -- object types. A grant row alone does not establish tenant ownership.
   IF NOT (CASE p_scope_key
     WHEN 'project' THEN EXISTS (SELECT FROM public.project_projects
       WHERE organization_id=p_tenant AND id=p_scope_id)
     WHEN 'client' THEN EXISTS (SELECT FROM public.external_organizations
       WHERE organization_id=p_tenant AND id=p_scope_id AND 'client'=ANY(roles))
     WHEN 'contract' THEN EXISTS (SELECT FROM public.commercial_documents
       WHERE organization_id=p_tenant AND id=p_scope_id AND document_type IN ('order','contract'))
     WHEN 'document' THEN p_module='finance' AND EXISTS (SELECT FROM public.finance_billing_document_drafts
       WHERE organization_id=p_tenant AND id=p_scope_id)
     ELSE false END) THEN RETURN false; END IF;
   IF NOT EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=p_module
       AND g.permission_key='READ' AND g.scope_key=p_scope_key AND g.scope_id=p_scope_id
       AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=v_now
       AND (g.ends_at IS NULL OR g.ends_at>v_now)
   ) THEN RETURN false; END IF;
 END IF;
 IF EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_actor AND g.module_key=p_module
     AND g.permission_key='READ' AND g.effect='deny' AND g.revoked_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=v_now) AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND ((g.scope_key='tenant' AND (g.scope_id IS NULL OR g.scope_id=p_tenant))
       OR (g.scope_key=p_scope_key AND (g.scope_id IS NULL OR g.scope_id=p_scope_id)))
 ) THEN RETURN false; END IF;

 RETURN NOT EXISTS (
   SELECT FROM public.platform_access_grants g
   WHERE g.organization_id=p_tenant AND (g.user_id=v_actor OR g.employee_id=v_employee)
     AND lower(btrim(g.module_key))=p_module AND lower(btrim(g.effect))='deny'
     AND lower(btrim(coalesce(g.status,'active'))) IN ('active','actif','enabled')
     AND g.archived_at IS NULL AND g.suspended_at IS NULL
     AND (g.starts_at IS NULL OR g.starts_at<=v_now) AND (g.ends_at IS NULL OR g.ends_at>v_now)
     AND (p_submodule IS NULL OR coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))=p_submodule))
     AND (coalesce(cardinality(g.action_keys),0)=0 OR EXISTS (
       SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k))='view'))
 );
END
$body$;
REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_founder_read_allowed(uuid,text,text,text,text,uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_context(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_role text:=p6one_verified_tenant_admin.demo_founder_subject_role(p_tenant);
BEGIN
 IF v_role IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('organizationId',p_tenant,'role',v_role,
   'authoritySource','verified_tenant_membership','allowedModules',(
     SELECT coalesce(jsonb_agg(q.module_key ORDER BY q.module_key),'[]'::jsonb)
     FROM (SELECT DISTINCT rp.module_key FROM public.canonical_role_permissions rp
        WHERE rp.role_key=v_role AND rp.permission_key='READ') q
     WHERE p6one_verified_tenant_admin.demo_founder_read_allowed(p_tenant,v_role,q.module_key,NULL,'tenant',NULL)
   ));
END
$body$;
REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_context(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_context(uuid) TO authenticated;

CREATE FUNCTION public.p6one_demo_founder_tenant_context(p_tenant uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER STABLE SET search_path=pg_catalog AS $body$
 SELECT p6one_verified_tenant_admin.demo_founder_tenant_context(p_tenant)
$body$;
REVOKE ALL ON FUNCTION public.p6one_demo_founder_tenant_context(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_demo_founder_tenant_context(uuid) TO authenticated;

CREATE FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_decision(
 p_tenant uuid,p_module text,p_permission text,p_submodule text,p_scope_key text,p_scope_id uuid
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE
 v_role text:=p6one_verified_tenant_admin.demo_founder_subject_role(p_tenant);
 v_allowed boolean:=false;
BEGIN
 IF v_role IS NULL THEN RETURN jsonb_build_object('allowed',false,'code','TENANT_AUTHORITY_UNAVAILABLE'); END IF;
 IF p_permission='READ' THEN
   v_allowed:=p6one_verified_tenant_admin.demo_founder_read_allowed(
     p_tenant,v_role,p_module,p_submodule,p_scope_key,p_scope_id);
 END IF;
 RETURN jsonb_build_object('allowed',v_allowed,'code',CASE WHEN v_allowed THEN 'ALLOW' ELSE 'DENIED' END,
   'source','verified_tenant_membership');
END
$body$;
REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_decision(uuid,text,text,text,text,uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_verified_tenant_admin.demo_founder_tenant_decision(uuid,text,text,text,text,uuid) TO authenticated;

CREATE FUNCTION public.p6one_demo_founder_tenant_decision(
 p_tenant uuid,p_module text,p_permission text,p_submodule text DEFAULT NULL,
 p_scope_key text DEFAULT 'tenant',p_scope_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER STABLE SET search_path=pg_catalog AS $body$
 SELECT p6one_verified_tenant_admin.demo_founder_tenant_decision(p_tenant,p_module,p_permission,p_submodule,p_scope_key,p_scope_id)
$body$;
REVOKE ALL ON FUNCTION public.p6one_demo_founder_tenant_decision(uuid,text,text,text,text,uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_demo_founder_tenant_decision(uuid,text,text,text,text,uuid) TO authenticated;
COMMIT;
