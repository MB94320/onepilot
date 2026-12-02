-- Candidate for the existing tenant Administration command contract.
-- Only membership suspension and reactivation are enabled.
BEGIN;
SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_membership_capabilities(uuid)') IS NOT NULL
   OR to_regprocedure('p6one_admin.command(text,uuid,text,uuid,text,jsonb)') IS NOT NULL
   OR to_regprocedure('p6one_admin.product_command(text,uuid,text,uuid,text,jsonb)') IS NOT NULL
   OR to_regprocedure('p6one_verified_tenant_admin.founder_role(uuid)') IS NULL
   OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
   OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
   OR to_regclass('public.canonical_tenant_seats') IS NULL
   OR NOT has_table_privilege(current_user,'public.organization_members','SELECT')
   OR NOT has_table_privilege(current_user,'public.organization_members','UPDATE')
   OR NOT has_table_privilege(current_user,'public.organizations','SELECT')
   OR NOT has_table_privilege(current_user,'public.organizations','UPDATE')
   OR NOT has_table_privilege(current_user,'public.platform_superadmins','SELECT')
   OR NOT has_table_privilege(current_user,'public.canonical_audit_events','INSERT')
   OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_LIFECYCLE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_membership;
REVOKE ALL ON SCHEMA p6one_admin_membership FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA p6one_admin_membership TO authenticated;

CREATE FUNCTION p6one_admin_membership.require_authority(p_tenant uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog
AS $authority$
DECLARE
 v_actor uuid := auth.uid();
 v_role text;
BEGIN
 IF p_tenant IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p6one_session_read.require_active(true) IS NULL
 THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;

 IF public.is_platform_superadmin() IS TRUE THEN
   v_role := p6one_verified_tenant_admin.founder_role(p_tenant);
 ELSE
   v_role := public.current_organization_role(p_tenant);
   IF public.p6one_authorize(p_tenant,'admin','ADMIN','tenant',NULL) IS DISTINCT FROM true
   THEN RAISE EXCEPTION 'ENTITLEMENT_DENIED' USING ERRCODE='42501'; END IF;
 END IF;
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 RETURN v_role;
END
$authority$;
REVOKE ALL ON FUNCTION p6one_admin_membership.require_authority(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.require_authority(uuid) TO authenticated;

CREATE FUNCTION p6one_admin_membership.operate(
 p_scope text,p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog
AS $operation$
DECLARE
 v_actor uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_role text;
 v_owner uuid;
 v_member public.organization_members%ROWTYPE;
 v_before jsonb;
 v_result jsonb;
 v_context jsonb;
BEGIN
 IF p_scope IS DISTINCT FROM 'tenant' OR p_tenant IS NULL
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('suspend_membership','reactivate_membership')
 THEN RAISE EXCEPTION 'ADMIN_CUTOVER_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_target IS NULL OR p_payload IS DISTINCT FROM '{}'::jsonb
    OR p_reason IS NULL OR p_reason !~ '[^[:space:]]' OR length(p_reason)>2000
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 v_role := p6one_admin_membership.require_authority(p_tenant);
 IF v_actor=p_target THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 -- Serialize lifecycle changes (including seat allocation) within this organization.
 SELECT owner_user_id INTO v_owner FROM public.organizations WHERE id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=v_actor
   AND CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END = v_role
   AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL
   AND starts_at<=v_now AND (ends_at IS NULL OR ends_at>v_now)
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_member FROM public.organization_members
 WHERE organization_id=p_tenant AND user_id=p_target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF p_target IS NOT DISTINCT FROM v_owner OR v_member.role NOT IN ('manager','member','user','external')
    OR v_member.role IS NULL OR EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=p_target)
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF v_member.revoked_at IS NOT NULL OR v_member.starts_at IS NULL OR v_member.starts_at>v_now
    OR (v_member.ends_at IS NOT NULL AND v_member.ends_at<=v_now)
 THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;

 v_before := jsonb_build_object('status',v_member.status,'suspended_at',v_member.suspended_at);
 IF p_action='suspend_membership' THEN
   IF v_member.status IS DISTINCT FROM 'active' OR v_member.suspended_at IS NOT NULL
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   UPDATE public.organization_members SET status='suspended',suspended_at=v_now
   WHERE organization_id=p_tenant AND user_id=p_target
   RETURNING status,suspended_at INTO STRICT v_member.status,v_member.suspended_at;
 ELSE
   IF v_member.status IS DISTINCT FROM 'suspended' OR v_member.suspended_at IS NULL
   THEN RAISE EXCEPTION 'CONFLICT' USING ERRCODE='22023'; END IF;
   IF NOT EXISTS (
     SELECT FROM public.canonical_tenant_seats
     WHERE organization_id=p_tenant AND seats_available>0
   ) THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
   UPDATE public.organization_members SET status='active',suspended_at=NULL
   WHERE organization_id=p_tenant AND user_id=p_target
   RETURNING status,suspended_at INTO STRICT v_member.status,v_member.suspended_at;
 END IF;
 v_context := jsonb_build_object('actor',v_actor,'scope','tenant','authority_source',v_role,
   'active_context',p_tenant,'target_tenant',p_tenant);
 v_result := jsonb_build_object('user_id',p_target,'organization_id',p_tenant,
   'status',v_member.status,'suspended_at',v_member.suspended_at);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(v_actor,p_tenant,'admin.'||p_action,'membership',p_target,'success',
   v_context||jsonb_build_object('reason',btrim(p_reason),'previous_state',v_before,'resulting_state',v_result));
 RETURN jsonb_build_object('result',v_result,'audit_context',v_context);
END
$operation$;
REVOKE ALL ON FUNCTION p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb) TO authenticated;

CREATE FUNCTION public.p6_admin_command(
 p_scope text,p_tenant uuid,p_action text,p_target uuid,p_reason text,p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER
SET search_path = pg_catalog
AS $route$
 SELECT p6one_admin_membership.operate(p_scope,p_tenant,p_action,p_target,p_reason,p_payload)
$route$;
REVOKE ALL ON FUNCTION public.p6_admin_command(text,uuid,text,uuid,text,jsonb)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_command(text,uuid,text,uuid,text,jsonb) TO authenticated;

CREATE FUNCTION public.p6_admin_membership_capabilities(p_tenant uuid)
RETURNS jsonb
LANGUAGE sql SECURITY INVOKER STABLE
SET search_path = pg_catalog
AS $capabilities$
 SELECT jsonb_build_object(
   'authority',p6one_admin_membership.require_authority(p_tenant),
   'actions',jsonb_build_array('suspend_membership','reactivate_membership')
 )
$capabilities$;
REVOKE ALL ON FUNCTION public.p6_admin_membership_capabilities(uuid)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_membership_capabilities(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
