-- Tenant Administration operator for the exact admin.audit READ scope only.
-- Requires admin-audit-delegated.sql and the installed membership authority.
BEGIN;
SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_admin_audit_delegation(uuid,text,uuid,text,timestamptz)') IS NOT NULL
   OR to_regprocedure('p6one_admin_membership.require_authority(uuid)') IS NULL
   OR to_regprocedure('public.p6_admin_delegated_audit(uuid,integer)') IS NULL
   OR NOT EXISTS (SELECT FROM public.canonical_scope_registry WHERE scope_key='admin.audit' AND resource_bound)
   OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_AUDIT_DELEGATION_OPERATOR_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_delegated_audit.operate(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_ends_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $operator$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_authority text;
 v_reason text := btrim(p_reason);
 v_grant public.canonical_access_grants%ROWTYPE;
BEGIN
 IF p_tenant IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('create','revoke')
   OR v_reason IS NULL OR length(v_reason) NOT BETWEEN 8 AND 2000
   OR (p_ends_at IS NOT NULL AND (NOT isfinite(p_ends_at) OR p_ends_at<=v_now OR p_action='revoke'))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 v_authority := p6one_admin_membership.require_authority(p_tenant);
 IF v_authority NOT IN ('tenant_admin','tenant_owner') OR v_authority IS NULL
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 -- Serialize grants on the same tenant using the existing Administration lock.
 PERFORM 1 FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 v_authority := p6one_admin_membership.require_authority(p_tenant);
 IF v_authority NOT IN ('tenant_admin','tenant_owner') OR v_authority IS NULL
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 IF p_action='create' THEN
   IF p_target=v_actor OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_target)
      OR EXISTS (SELECT FROM public.organizations WHERE id=p_tenant AND owner_user_id=p_target)
   THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM public.organization_members m
   WHERE m.organization_id=p_tenant AND m.user_id=p_target
     AND lower(btrim(m.role)) IN ('manager','member','user')
     AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
     AND (m.ends_at IS NULL OR (p_ends_at IS NOT NULL AND p_ends_at<=m.ends_at))
   FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

   IF EXISTS (
     SELECT FROM public.canonical_access_grants g
     WHERE g.organization_id=p_tenant AND g.user_id=p_target AND g.module_key='admin'
       AND g.permission_key='READ' AND g.revoked_at IS NULL
       AND (g.ends_at IS NULL OR g.ends_at>v_now)
       AND ((g.effect='allow' AND g.scope_key='admin.audit' AND g.scope_id=p_tenant)
         OR (g.effect='deny' AND g.scope_key IN ('tenant','admin.audit')
           AND (g.scope_id IS NULL OR g.scope_id=p_tenant)
           AND (p_ends_at IS NULL OR g.starts_at<p_ends_at)))
   ) THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

   INSERT INTO public.canonical_access_grants
     (organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,created_by,reason)
   VALUES (p_tenant,p_target,'admin','READ','admin.audit',p_tenant,'allow',v_now,p_ends_at,v_actor,v_reason)
   RETURNING * INTO STRICT v_grant;
 ELSE
   UPDATE public.canonical_access_grants
   SET revoked_at=v_now
   WHERE id=p_target AND organization_id=p_tenant AND module_key='admin'
     AND permission_key='READ' AND scope_key='admin.audit' AND scope_id=p_tenant
     AND effect='allow' AND revoked_at IS NULL
   RETURNING * INTO v_grant;
   IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 END IF;

 INSERT INTO public.canonical_audit_events
  (actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES (v_actor,p_tenant,'admin.'||p_action||'_audit_delegation','grant',v_grant.id,'success',
   jsonb_build_object('authority_source',v_authority,'scope','admin.audit','permission','READ',
     'recipient_id',v_grant.user_id,'ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at,'reason',v_reason));
 RETURN jsonb_build_object('id',v_grant.id,'organization_id',p_tenant,'user_id',v_grant.user_id,
   'scope','admin.audit','permission','READ','ends_at',v_grant.ends_at,'revoked_at',v_grant.revoked_at);
END
$operator$;
REVOKE ALL ON FUNCTION p6one_admin_delegated_audit.operate(uuid,text,uuid,text,timestamptz)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_delegated_audit.operate(uuid,text,uuid,text,timestamptz) TO authenticated;

CREATE FUNCTION public.p6_admin_audit_delegation(
 p_tenant uuid,p_action text,p_target uuid,p_reason text,p_ends_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER
SET search_path = pg_catalog
AS $command$
 SELECT p6one_admin_delegated_audit.operate(p_tenant,p_action,p_target,p_reason,p_ends_at)
$command$;
REVOKE ALL ON FUNCTION public.p6_admin_audit_delegation(uuid,text,uuid,text,timestamptz)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_audit_delegation(uuid,text,uuid,text,timestamptz) TO authenticated;


CREATE FUNCTION p6one_admin_delegated_audit.capability(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $capability$
DECLARE
 v_read boolean := false;
 v_manage boolean := false;
BEGIN
 IF p_tenant IS NULL THEN RETURN NULL; END IF;
 BEGIN
   PERFORM p6one_admin_delegated_audit.require_read(p_tenant);
   v_read := true;
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   v_manage := coalesce(p6one_admin_membership.require_authority(p_tenant) IN ('tenant_admin','tenant_owner'),false);
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 RETURN jsonb_build_object('organization_id',p_tenant,'can_read',v_read,'can_manage',v_manage);
END
$capability$;
REVOKE ALL ON FUNCTION p6one_admin_delegated_audit.capability(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_delegated_audit.capability(uuid) TO authenticated;

CREATE FUNCTION public.p6_admin_audit_delegation_capability(p_tenant uuid)
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER STABLE
SET search_path = pg_catalog
AS $route$
 SELECT p6one_admin_delegated_audit.capability(p_tenant)
$route$;
REVOKE ALL ON FUNCTION public.p6_admin_audit_delegation_capability(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_audit_delegation_capability(uuid) TO authenticated;

CREATE FUNCTION p6one_admin_delegated_audit.management(
 p_tenant uuid,p_recipients uuid[],p_grant uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $management$
DECLARE
 v_role text;
 v_rows jsonb;
BEGIN
 IF p_tenant IS NULL OR (p_recipients IS NULL)=(p_grant IS NULL)
    OR (p_recipients IS NOT NULL AND (cardinality(p_recipients) NOT BETWEEN 1 AND 50
      OR array_position(p_recipients,NULL::uuid) IS NOT NULL))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 v_role := p6one_admin_membership.require_authority(p_tenant);
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.id),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT id,user_id,ends_at,revoked_at
   FROM public.canonical_access_grants
   WHERE organization_id=p_tenant AND module_key='admin' AND permission_key='READ'
     AND scope_key='admin.audit' AND scope_id=p_tenant AND effect='allow'
     AND (id=p_grant OR (p_grant IS NULL AND user_id=ANY(p_recipients) AND revoked_at IS NULL
       AND (ends_at IS NULL OR ends_at>statement_timestamp())))
   ORDER BY id LIMIT 101
 ) AS g;
 IF jsonb_array_length(v_rows)>100 THEN RAISE EXCEPTION 'SOURCE_OF_TRUTH_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('organization_id',p_tenant,'rows',v_rows);
END
$management$;
REVOKE ALL ON FUNCTION p6one_admin_delegated_audit.management(uuid,uuid[],uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_delegated_audit.management(uuid,uuid[],uuid) TO authenticated;

CREATE FUNCTION public.p6_admin_audit_delegation_management(
 p_tenant uuid,p_recipients uuid[] DEFAULT NULL,p_grant uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER STABLE
SET search_path = pg_catalog
AS $route$
 SELECT p6one_admin_delegated_audit.management(p_tenant,p_recipients,p_grant)
$route$;
REVOKE ALL ON FUNCTION public.p6_admin_audit_delegation_management(uuid,uuid[],uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_audit_delegation_management(uuid,uuid[],uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
