-- Administrative membership references for companies previously created by this platform actor.
-- No tenant membership, Auth identity information or tenant data is read or changed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_organization_members') IS NOT NULL
 OR to_regprocedure('public.p6_admin_platform_organization_members(uuid,uuid)') IS NOT NULL
 OR to_regprocedure('p6one_admin_organization_designation.require_session()') IS NULL
 OR to_regprocedure('p6one_admin_organization_designation.governed_company(uuid)') IS NULL
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 OR (SELECT count(*) FROM pg_class WHERE oid IN (
   to_regclass('public.organizations'),to_regclass('public.organization_members'),to_regclass('public.canonical_audit_events')
 ) AND relrowsecurity)<>3
 THEN RAISE EXCEPTION 'ADM_PLATFORM_ORGANIZATION_MEMBERS_PREREQUISITES'; END IF;
 PERFORM m.organization_id,m.user_id,m.role,m.status,m.starts_at,m.ends_at,m.suspended_at,m.revoked_at
  FROM public.organization_members m LIMIT 0;
END
$preflight$;

CREATE SCHEMA p6one_admin_organization_members;
REVOKE ALL ON SCHEMA p6one_admin_organization_members FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_organization_members TO authenticated;

CREATE FUNCTION p6one_admin_organization_members.read_page(p_organization uuid,p_after uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_session uuid;
 v_now timestamptz:=statement_timestamp();
 v_rows jsonb;
 v_next uuid;
BEGIN
 v_session:=p6one_admin_organization_designation.require_session();
 IF p_organization IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 IF NOT p6one_admin_organization_designation.governed_company(p_organization)
 THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;

 WITH page AS MATERIALIZED (
  SELECT m.user_id,m.role,m.ends_at,CASE
   WHEN m.revoked_at IS NOT NULL OR m.status='revoked' THEN 'revoked'
   WHEN m.suspended_at IS NOT NULL OR m.status='suspended' THEN 'suspended'
   WHEN m.ends_at<=v_now THEN 'expired'
   WHEN m.status='active' AND m.starts_at<=v_now THEN 'active'
   ELSE 'pending' END AS state
  FROM public.organization_members m WHERE m.organization_id=p_organization
   AND (p_after IS NULL OR m.user_id>p_after)
  ORDER BY m.user_id LIMIT 51
 ), displayed AS (
  SELECT * FROM page ORDER BY user_id LIMIT 50
 )
 SELECT coalesce(jsonb_agg(to_jsonb(displayed) ORDER BY displayed.user_id),'[]'::jsonb),
        CASE WHEN (SELECT count(*) FROM page)>50 THEN (SELECT user_id FROM displayed ORDER BY user_id DESC LIMIT 1) END
 INTO v_rows,v_next FROM displayed;

 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_organization,'admin.platform.organization_members.read','organization',p_organization,'success',
        jsonb_build_object('authority_source','platform_superadmin','session_id',v_session,'continuation',p_after IS NOT NULL,'count',jsonb_array_length(v_rows)));
 RETURN jsonb_build_object('organization_id',p_organization,'members',v_rows,'next_after',v_next);
END
$fn$;

CREATE FUNCTION public.p6_admin_platform_organization_members(p_organization uuid,p_after uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_organization_members.read_page(p_organization,p_after)
$fn$;
REVOKE ALL ON FUNCTION p6one_admin_organization_members.read_page(uuid,uuid),public.p6_admin_platform_organization_members(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_organization_members.read_page(uuid,uuid),public.p6_admin_platform_organization_members(uuid,uuid)
 TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
