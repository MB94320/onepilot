-- Narrow read-only projection of the two audited membership lifecycle transitions.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_admin_membership_history(uuid,uuid)') IS NOT NULL
   OR to_regprocedure('p6one_admin_membership.read_history(uuid,uuid)') IS NOT NULL
   OR to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NULL
   OR md5(pg_get_functiondef(to_regprocedure('p6one_admin_membership.require_authority(uuid)')))
      IS DISTINCT FROM '60ab870969d7b3a589329d376d84aaf3'
   OR NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('public.canonical_audit_events') AND relrowsecurity)
   OR EXISTS(SELECT FROM pg_policy WHERE polrelid=to_regclass('public.canonical_audit_events') AND polcmd IN ('a','*'))
   OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_HISTORY_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_membership.read_history(p_tenant uuid,p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog
AS $history$
DECLARE
 v_actor uuid:=auth.uid();
 v_role text;
 v_now timestamptz:=statement_timestamp();
 v_rows jsonb;
BEGIN
 v_role:=p6one_admin_membership.require_authority(p_tenant);
 IF p_target IS NULL OR NOT EXISTS(
   SELECT FROM public.organization_members m
   WHERE m.organization_id=p_tenant AND m.user_id=v_actor AND m.status='active'
     AND m.starts_at<=v_now AND (m.ends_at IS NULL OR m.ends_at>v_now)
     AND m.suspended_at IS NULL AND m.revoked_at IS NULL
     AND CASE m.role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE m.role END=v_role
 )
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=p_target)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(traces) ORDER BY traces.occurred_at DESC,traces.id DESC),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT id,organization_id,target_type,target_id,result,action_key,occurred_at
   FROM public.canonical_audit_events
   WHERE organization_id=p_tenant AND target_type='membership' AND target_id=p_target AND result='success'
     AND action_key IN ('admin.suspend_membership','admin.reactivate_membership')
   ORDER BY occurred_at DESC,id DESC
   LIMIT 21
 ) traces;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_target,'rows',v_rows);
END
$history$;

CREATE FUNCTION public.p6_admin_membership_history(p_tenant uuid,p_target uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER STABLE
SET search_path=pg_catalog
AS $project$
 SELECT p6one_admin_membership.read_history(p_tenant,p_target)
$project$;

REVOKE ALL ON FUNCTION p6one_admin_membership.read_history(uuid,uuid),public.p6_admin_membership_history(uuid,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.read_history(uuid,uuid),public.p6_admin_membership_history(uuid,uuid)
  TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
