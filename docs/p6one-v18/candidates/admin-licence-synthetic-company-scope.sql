-- Extend only the four manual licence commands to governed companies created by the Founder on DEMO.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
       'p6one_admin_organization_create.create_company(uuid,text,text,uuid,text)'))
      IS DISTINCT FROM '7e157b15efdda01a95652cf3f10e83ca'
    OR to_regprocedure('p6one_verified_tenant_admin.manual_licence_allowed(uuid)') IS NOT NULL
    OR (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.authorization_audit_logs')) IS DISTINCT FROM true
    OR EXISTS (SELECT FROM pg_policy WHERE polrelid=to_regclass('public.authorization_audit_logs'))
    OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated')) <> 2
    OR EXISTS (
      SELECT FROM pg_roles caller
      JOIN pg_class audit ON audit.oid=to_regclass('public.authorization_audit_logs')
      JOIN pg_roles privileged ON privileged.oid=audit.relowner OR privileged.rolbypassrls OR privileged.rolsuper
      WHERE caller.rolname IN ('anon','authenticated')
         AND (caller.oid=privileged.oid
           OR pg_has_role(caller.oid,privileged.oid,'SET')
           OR pg_has_role(caller.oid,privileged.oid,'USAGE'))
    )
 THEN RAISE EXCEPTION 'ADM18_SYNTHETIC_LICENCE_CREATE_BASELINE'; END IF;
END
$preflight$;

-- Only the reviewed creation event, owner and DEMO authentication establish this scope.
CREATE FUNCTION p6one_verified_tenant_admin.manual_licence_allowed(p_tenant uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=pg_catalog AS $fn$
BEGIN
 IF p6one_verified_tenant_admin.demo_business_role(p_tenant) IS NOT NULL THEN RETURN true; END IF;
 IF auth.uid() IS NULL
    OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1'
    OR auth.jwt()->>'role' IS DISTINCT FROM 'authenticated'
    OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR public.is_platform_superadmin() IS DISTINCT FROM true
    OR p6one_session_read.require_active(true) IS NULL
 THEN RETURN false; END IF;

 RETURN EXISTS (
  SELECT FROM public.organizations o
  JOIN public.organization_members m ON m.organization_id=o.id AND m.user_id=o.owner_user_id
  JOIN auth.users u ON u.id=o.owner_user_id
  JOIN public.authorization_audit_logs a ON a.organization_id=o.id AND a.resource_id=o.id
      AND a.target_user_id=o.owner_user_id AND a.user_id=auth.uid()
  WHERE o.id=p_tenant AND o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
   AND m.role='owner' AND m.status='active' AND m.starts_at<=statement_timestamp()
   AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL
   AND u.role='authenticated' AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
   AND u.raw_app_meta_data->>'p6one_demo360_bootstrap' ~ '^rstazhtzkfftspusooqc/[0-9a-f-]{36}/[a-z_]+$'
   AND NOT EXISTS (SELECT FROM public.platform_superadmins g WHERE g.user_id=u.id)
   AND a.module_key='administration' AND a.action_key='organization_created' AND a.resource_type='organization'
   AND a.decision='allow' AND a.decision_source='platform_superadmin' AND a.session_id IS NOT NULL
   AND a.metadata->>'slug'=o.slug AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
 );
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$fn$;
REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.manual_licence_allowed(uuid) FROM PUBLIC,anon,authenticated,service_role;

DO $scope$
DECLARE
  item record;
  function_id regprocedure;
  definition text;
  body text;
  prior_command constant text := 'p6one_verified_tenant_admin.demo_business_role(p_organization_id) IS NULL';
  current_command constant text := 'NOT p6one_verified_tenant_admin.manual_licence_allowed(p_organization_id)';
  prior_targets constant text := $target$WHERE o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
      AND p6one_verified_tenant_admin.demo_business_role(o.id) IS NOT NULL$target$;
  current_targets constant text := $target$WHERE (o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
            OR (o.slug LIKE 'qa-%' AND o.type='company'))
      AND p6one_verified_tenant_admin.manual_licence_allowed(o.id)$target$;
  before_text text;
  after_text text;

BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)','65562c743e7ef1c490455550c9a65c46',false),
    ('public.p6_admin_manual_subscription_targets()','108205825cc233b8423cf548cc38aad8',true),
    ('public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)','e8e04410206bd7459140bee71f788f9d',false),
    ('public.p6_admin_manual_subscription_lifecycle_targets()','0482bb59806be30b12983e66fd91cc2f',true)
  ) AS functions(signature, original_md5, targets) LOOP
    function_id := to_regprocedure(item.signature);
    definition := pg_get_functiondef(function_id);
    SELECT prosrc INTO body FROM pg_proc WHERE oid=function_id;
    before_text := CASE WHEN item.targets THEN prior_targets ELSE prior_command END;
    after_text := CASE WHEN item.targets THEN current_targets ELSE current_command END;
    IF md5(body) IS DISTINCT FROM item.original_md5 OR strpos(definition,before_text)=0
    THEN RAISE EXCEPTION 'ADM18_SYNTHETIC_LICENCE_COMMAND_BASELINE: %',item.signature; END IF;
    EXECUTE replace(definition,before_text,after_text);
  END LOOP;
END
$scope$;
COMMIT;
