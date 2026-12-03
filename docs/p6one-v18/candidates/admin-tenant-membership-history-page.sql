-- Read past the first 20 membership transitions while preserving their bigint identifiers.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_admin_membership.read_history(uuid,uuid)') IS NULL
    OR to_regprocedure('public.p6_admin_membership_history_page(uuid,uuid,timestamptz,bigint)') IS NOT NULL
    OR NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid='public.canonical_audit_events'::regclass
                  AND attname='id' AND atttypid='bigint'::regtype AND NOT attisdropped)
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.canonical_audit_events'::regclass AND relrowsecurity)
    OR EXISTS(SELECT FROM pg_policy WHERE polrelid='public.canonical_audit_events'::regclass AND polcmd IN ('a','*'))
    OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_MEMBERSHIP_HISTORY_PAGE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION p6one_admin_membership.read_history_page(
 p_tenant uuid,p_target uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog
AS $page$
DECLARE v_rows jsonb;
BEGIN
 -- Use the installed membership audit reader's existing tenant, target and AAL2 guard.
 PERFORM p6one_admin_membership.read_history(p_tenant,p_target);
 IF (p_before_at IS NULL)<>(p_before_id IS NULL)
    OR (p_before_at IS NOT NULL AND (NOT isfinite(p_before_at) OR p_before_id<=0))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(traces)||jsonb_build_object('id',traces.id::text,
          'occurred_at',to_char(traces.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))
          ORDER BY traces.occurred_at DESC,traces.id DESC),'[]'::jsonb) INTO v_rows
 FROM (
   SELECT id,organization_id,target_type,target_id,result,action_key,occurred_at
   FROM public.canonical_audit_events
   WHERE organization_id=p_tenant AND target_type='membership' AND target_id=p_target AND result='success'
     AND action_key IN ('admin.suspend_membership','admin.reactivate_membership')
     AND (p_before_at IS NULL OR (occurred_at,id)<(p_before_at,p_before_id))
   ORDER BY occurred_at DESC,id DESC
   LIMIT 21
 ) traces;
 RETURN jsonb_build_object('organization_id',p_tenant,'user_id',p_target,'rows',v_rows);
END
$page$;

CREATE FUNCTION public.p6_admin_membership_history_page(
 p_tenant uuid,p_target uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER STABLE SET search_path=pg_catalog
AS $public$
 SELECT p6one_admin_membership.read_history_page(p_tenant,p_target,p_before_at,p_before_id)
$public$;

REVOKE ALL ON FUNCTION p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint),
 public.p6_admin_membership_history_page(uuid,uuid,timestamptz,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint),
 public.p6_admin_membership_history_page(uuid,uuid,timestamptz,bigint) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
