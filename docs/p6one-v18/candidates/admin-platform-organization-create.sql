-- Synthetic organization provisioning only. Review before deploying to DEMO.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_organization_create') IS NOT NULL
    OR to_regprocedure('public.p6_admin_create_organization(uuid,text,text,uuid,text)') IS NOT NULL
    OR to_regprocedure('public.is_platform_superadmin()') IS NULL
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR to_regclass('public.platform_superadmins') IS NULL
    OR to_regclass('public.authorization_audit_logs') IS NULL
    OR to_regclass('public.organizations_slug_key') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADM_ORGANIZATION_CREATE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_organization_create;
REVOKE ALL ON SCHEMA p6one_admin_organization_create FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_organization_create TO authenticated;

CREATE FUNCTION p6one_admin_organization_create.create_company(
 p_organization uuid,p_name text,p_slug text,p_owner uuid,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_actor uuid := auth.uid();
 v_session uuid;
 v_inserted uuid;
 v_name text := btrim(coalesce(p_name,''));
 v_slug text := btrim(coalesce(p_slug,''));
 v_reason text := btrim(coalesce(p_reason,''));
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF public.is_platform_superadmin() IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 v_session := p6one_session_read.require_active(true);
 IF v_session IS NULL THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;

 IF p_organization IS NULL OR p_owner IS NULL OR length(v_name) NOT BETWEEN 3 AND 120
    OR length(v_slug) NOT BETWEEN 7 AND 63 OR v_slug !~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
    OR length(v_reason) NOT BETWEEN 12 AND 500
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 -- The recipient must already exist and carry the server-managed DEMO fixture marker.
 PERFORM FROM auth.users u JOIN public.profiles p ON p.id=u.id
 WHERE u.id=p_owner AND u.id<>v_actor AND u.role='authenticated'
   AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
   AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
   AND u.raw_app_meta_data->>'p6one_demo360_bootstrap' ~ '^rstazhtzkfftspusooqc/[0-9a-f-]{36}/[a-z_]+$'
   AND NOT EXISTS (SELECT FROM public.platform_superadmins g WHERE g.user_id=u.id)
 FOR SHARE OF u,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'OWNER_NOT_ELIGIBLE' USING ERRCODE='42501'; END IF;

 INSERT INTO public.organizations(id,name,slug,type,owner_user_id)
 VALUES(p_organization,v_name,v_slug,'company',p_owner) ON CONFLICT DO NOTHING
 RETURNING id INTO v_inserted;

 IF v_inserted IS NOT NULL THEN
  INSERT INTO public.organization_members(organization_id,user_id,role,status)
  VALUES(v_inserted,p_owner,'owner','active');
  INSERT INTO public.authorization_audit_logs(user_id,target_user_id,organization_id,module_key,
    action_key,resource_type,resource_id,decision,decision_source,reason,session_id,metadata)
  VALUES(v_actor,p_owner,v_inserted,'administration','organization_created','organization',v_inserted,
    'allow','platform_superadmin',v_reason,v_session,jsonb_build_object('slug',v_slug,'first_role','owner','type','company'));
 ELSIF NOT EXISTS(
  SELECT FROM public.organizations o JOIN public.organization_members m
   ON m.organization_id=o.id AND m.user_id=p_owner
  JOIN public.authorization_audit_logs a ON a.organization_id=o.id AND a.resource_id=o.id
   AND a.action_key='organization_created' AND a.user_id=v_actor AND a.target_user_id=p_owner
   AND a.reason=v_reason AND a.decision='allow' AND a.decision_source='platform_superadmin'
  WHERE o.id=p_organization AND o.slug=v_slug AND o.name=v_name AND o.owner_user_id=p_owner
   AND m.role='owner' AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
 ) THEN
  RAISE EXCEPTION 'ORGANIZATION_CONFLICT' USING ERRCODE='23505';
 END IF;

 RETURN jsonb_build_object('id',p_organization,'name',v_name,'slug',v_slug,'ownerId',p_owner);
END
$fn$;

CREATE FUNCTION public.p6_admin_create_organization(uuid,text,text,uuid,text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $rpc$
 SELECT p6one_admin_organization_create.create_company($1,$2,$3,$4,$5)
$rpc$;

REVOKE ALL ON FUNCTION p6one_admin_organization_create.create_company(uuid,text,text,uuid,text),
 public.p6_admin_create_organization(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_organization_create.create_company(uuid,text,text,uuid,text),
 public.p6_admin_create_organization(uuid,text,text,uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
