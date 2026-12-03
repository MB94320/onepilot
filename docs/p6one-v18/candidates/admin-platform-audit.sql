-- Read-only projection of administrative events for the platform audit register.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_platform_audit') IS NOT NULL
    OR to_regprocedure('public.p6_admin_platform_audit(integer)') IS NOT NULL
    OR to_regprocedure('public.is_platform_superadmin()') IS NULL
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
    OR (SELECT count(*) FROM pg_class WHERE oid IN (
      to_regclass('public.canonical_audit_events'),to_regclass('public.authorization_audit_logs')
    ) AND relrowsecurity)<>2
 THEN RAISE EXCEPTION 'ADMIN_PLATFORM_AUDIT_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_platform_audit;
REVOKE ALL ON SCHEMA p6one_admin_platform_audit FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_platform_audit TO authenticated;

CREATE FUNCTION p6one_admin_platform_audit.read_page(p_offset integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $read$
DECLARE
 v_total bigint;
 v_rows jsonb;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF public.is_platform_superadmin() IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_session_read.require_active(true) IS NULL
 THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_offset%50<>0
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 WITH permitted AS MATERIALIZED (
  SELECT a.id::text AS id,a.actor_user_id,a.organization_id,a.action_key,a.target_type,a.target_id,a.result,a.occurred_at,
   CASE WHEN a.metadata->>'authority_source' IN ('platform_superadmin','tenant_owner','tenant_admin')
    THEN a.metadata->>'authority_source' END AS authority_source
  FROM public.canonical_audit_events a
  WHERE a.target_type IN ('account','organization','platform','membership','invitation','grant','canonical_access_grants','subscription')
    AND (
      a.action_key IN ('admin.people.read','admin.sessions.read','admin.suspend_membership','admin.reactivate_membership',
        'admin.set_membership_role','admin.set_membership_modules','admin.modify_profile','admin.create_project_grant',
        'admin.revoke_project_grant','admin.create_invitation','admin.cancel_invitation','admin.change_plan',
        'admin.invitation_claim.prepare','admin.invitation_claim.verify','admin.invitation_claim.activate')
      OR a.action_key ~ '^admin\.(access_delegation|project_role_assignment)\.(create|extend|suspend|reactivate|revoke)$'
    )
  UNION ALL
  SELECT a.id::text,a.user_id,a.organization_id,
   CASE a.action_key WHEN 'platform_plan_version_created' THEN 'admin.publish_plan_version' ELSE 'admin.assign_subscription' END,
   CASE a.resource_type WHEN 'platform_plan' THEN 'platform' ELSE 'subscription' END,
   a.resource_id,a.decision,a.occurred_at,a.decision_source
  FROM public.authorization_audit_logs a
  WHERE a.module_key='administration' AND a.decision_source='platform_superadmin'
    AND ((a.action_key='platform_plan_version_created' AND a.organization_id IS NULL AND a.resource_type='platform_plan')
      OR (a.action_key='subscription_assigned' AND a.organization_id IS NOT NULL AND a.resource_type='platform_subscription'))
 ), page AS (
  SELECT * FROM permitted ORDER BY occurred_at DESC,id DESC LIMIT 50 OFFSET p_offset
 )
 SELECT (SELECT count(*) FROM permitted),
   coalesce(jsonb_agg(to_jsonb(page) ORDER BY page.occurred_at DESC,page.id DESC),'[]'::jsonb)
 INTO v_total,v_rows FROM page;

 RETURN jsonb_build_object('scope','platform','rows',v_rows,'total',v_total,'limit',50,'offset',p_offset);
END
$read$;

CREATE FUNCTION public.p6_admin_platform_audit(p_offset integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $wrapper$
 SELECT p6one_admin_platform_audit.read_page(p_offset)
$wrapper$;

REVOKE ALL ON FUNCTION p6one_admin_platform_audit.read_page(integer),public.p6_admin_platform_audit(integer)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_platform_audit.read_page(integer),public.p6_admin_platform_audit(integer)
 TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
