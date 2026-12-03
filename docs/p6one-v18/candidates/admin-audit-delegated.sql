-- Local candidate for independent organization Administration audit consultation.
-- It registers one scope and creates no account, role assignment or grant.
BEGIN;
SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_admin_delegated_audit(uuid,integer)') IS NOT NULL
   OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL
   OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
   OR NOT EXISTS (SELECT FROM public.canonical_module_registry WHERE module_key='admin' AND active)
   OR NOT EXISTS (SELECT FROM public.canonical_permission_registry WHERE permission_key='READ')
 THEN RAISE EXCEPTION 'ADMIN_AUDIT_DELEGATION_PREREQUISITES'; END IF;
END
$preflight$;

INSERT INTO public.canonical_scope_registry (scope_key,fr_label,resource_bound)
VALUES ('admin.audit','Audit de l’administration de l’organisation',true);

CREATE SCHEMA p6one_admin_delegated_audit;
REVOKE ALL ON SCHEMA p6one_admin_delegated_audit FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_admin_delegated_audit TO authenticated;


CREATE FUNCTION p6one_admin_delegated_audit.require_read(p_tenant uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $authorize$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_allow boolean;
 v_veto boolean;
BEGIN
 IF p_tenant IS NULL
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p6one_session_read.require_active(true) IS NULL
 THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF public.is_platform_superadmin() IS DISTINCT FROM false
   OR NOT EXISTS (
     SELECT FROM public.organization_members m
     WHERE m.organization_id=p_tenant AND m.user_id=v_actor
       AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
       AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
       AND lower(btrim(m.role)) IN ('owner','admin','manager','member','user')
   )
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_commercial.feature_entitled(p_tenant,'module.admin') IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(bool_or(g.effect='allow' AND g.scope_key='admin.audit' AND g.scope_id=p_tenant),false),
        coalesce(bool_or(g.effect='deny'),false)
 INTO v_allow,v_veto
 FROM public.canonical_access_grants g
 WHERE g.organization_id=p_tenant AND g.user_id=v_actor
   AND g.module_key='admin' AND g.permission_key='READ'
   AND g.scope_key IN ('tenant','admin.audit')
   AND (g.scope_id IS NULL OR g.scope_id=p_tenant)
   AND g.revoked_at IS NULL AND g.starts_at<=v_now
   AND (g.ends_at IS NULL OR g.ends_at>v_now);

 IF v_veto OR NOT v_allow
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;


END
$authorize$;
REVOKE ALL ON FUNCTION p6one_admin_delegated_audit.require_read(uuid)
 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION p6one_admin_delegated_audit.read_page(p_tenant uuid,p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $read$

DECLARE
 v_actor uuid := auth.uid();
 v_rows jsonb;
 v_total bigint;
BEGIN
 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 PERFORM p6one_admin_delegated_audit.require_read(p_tenant);

 -- Only operational Administration event summaries. Confidential payloads,
 -- actors, affected users and platform-wide events stay in the standard audit.
 WITH permitted AS MATERIALIZED (
   SELECT a.id,a.action_key,a.result,a.occurred_at
   FROM public.canonical_audit_events a
   WHERE a.organization_id=p_tenant AND a.action_key IN (
     'admin.suspend_membership','admin.reactivate_membership','admin.set_membership_role',
     'admin.set_membership_modules','admin.create_project_grant','admin.revoke_project_grant',
     'admin.create_invitation','admin.cancel_invitation'
   )
 ), page AS (
   SELECT id,action_key,result,occurred_at FROM permitted ORDER BY occurred_at DESC,id DESC
   LIMIT 50 OFFSET p_offset
 )
 SELECT (SELECT count(*) FROM permitted),
     coalesce(jsonb_agg(to_jsonb(page) ORDER BY page.occurred_at DESC,page.id DESC),'[]'::jsonb)
 INTO v_total,v_rows FROM page;

 INSERT INTO public.canonical_audit_events
  (actor_user_id,organization_id,action_key,target_type,result,metadata)
 VALUES (v_actor,p_tenant,'admin.audit.read.delegated','organization','success',
   jsonb_build_object('authority_source','admin.audit','offset',p_offset,'returned_rows',jsonb_array_length(v_rows)));

 RETURN jsonb_build_object('organization_id',p_tenant,'rows',v_rows,'total',v_total,'limit',50,'offset',p_offset);
END
$read$;
REVOKE ALL ON FUNCTION p6one_admin_delegated_audit.read_page(uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_delegated_audit.read_page(uuid,integer) TO authenticated;

CREATE FUNCTION public.p6_admin_delegated_audit(p_tenant uuid,p_offset integer DEFAULT 0)
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER
SET search_path = pg_catalog
AS $route$
 SELECT p6one_admin_delegated_audit.read_page(p_tenant,p_offset)
$route$;
REVOKE ALL ON FUNCTION public.p6_admin_delegated_audit(uuid,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_delegated_audit(uuid,integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
