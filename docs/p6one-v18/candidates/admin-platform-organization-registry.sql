-- Report only administrative identities from the existing registry and governed QA creations.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_platform_organization_registry') IS NOT NULL
    OR to_regprocedure('public.p6_admin_platform_organization_registry(integer,text,text)') IS NOT NULL
    OR to_regprocedure('public.is_platform_superadmin()') IS NULL
    OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
    OR to_regprocedure('public.p6_admin_create_organization(uuid,text,text,uuid,text)') IS NULL
    OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
    OR (SELECT count(*) FROM pg_class WHERE oid IN (
      to_regclass('public.organizations'),to_regclass('public.organization_members'),
      to_regclass('public.authorization_audit_logs')
    ) AND relrowsecurity)<>3
 THEN RAISE EXCEPTION 'ADM_PLATFORM_ORGANIZATION_REGISTRY_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_platform_organization_registry;
REVOKE ALL ON SCHEMA p6one_admin_platform_organization_registry FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_platform_organization_registry TO authenticated;

CREATE FUNCTION p6one_admin_platform_organization_registry.read_page(p_offset integer,p_field text,p_query text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_actor uuid:=auth.uid();
 v_reference uuid;
 v_total bigint;
 v_rows jsonb;
BEGIN
 IF v_actor IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
 THEN RAISE EXCEPTION 'MFA_REQUIRED' USING ERRCODE='42501'; END IF;
 IF public.is_platform_superadmin() IS DISTINCT FROM true
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF p6one_session_read.require_active(true) IS NULL
 THEN RAISE EXCEPTION 'SESSION_REQUIRED' USING ERRCODE='42501'; END IF;

 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_offset%50<>0
    OR (p_field IS NULL)<>(p_query IS NULL)
    OR (p_field IS NOT NULL AND (
      p_field NOT IN ('name','slug','reference') OR length(btrim(p_query)) NOT BETWEEN 1 AND 120
      OR p_query<>btrim(p_query) OR p_query~'[[:cntrl:]]'
    ))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 IF p_field='reference' THEN
  IF p_query !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
  v_reference:=p_query::uuid;
 END IF;

 WITH permitted AS MATERIALIZED (
  SELECT o.id,o.name,o.slug,o.type,o.created_at
  FROM public.organizations o
  WHERE (p_field IS NULL OR (p_field='reference' AND o.id=v_reference)
    OR (p_field='name' AND strpos(lower(o.name),lower(p_query))>0)
    OR (p_field='slug' AND strpos(lower(o.slug),lower(p_query))>0))
   AND (EXISTS(
    SELECT FROM public.organization_members m WHERE m.organization_id=o.id AND m.user_id=v_actor
      AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   ) OR (o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$' AND EXISTS(
    SELECT FROM public.authorization_audit_logs a
    WHERE a.organization_id=o.id AND a.resource_id=o.id AND a.user_id=v_actor
      AND a.target_user_id IS NOT NULL AND a.session_id IS NOT NULL
      AND a.module_key='administration' AND a.action_key='organization_created'
      AND a.resource_type='organization' AND a.decision='allow' AND a.decision_source='platform_superadmin'
      AND a.metadata->>'slug'=o.slug AND a.metadata->>'first_role'='owner' AND a.metadata->>'type'='company'
   )))
 ), page AS (
  SELECT * FROM permitted ORDER BY id LIMIT 50 OFFSET p_offset
 )
 SELECT (SELECT count(*) FROM permitted),coalesce(jsonb_agg(to_jsonb(page) ORDER BY page.id),'[]'::jsonb)
 INTO v_total,v_rows FROM page;

 RETURN jsonb_build_object('scope','platform','total',v_total,'limit',50,'offset',p_offset,'rows',v_rows);
END
$fn$;

CREATE FUNCTION public.p6_admin_platform_organization_registry(p_offset integer,p_field text,p_query text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $rpc$
 SELECT p6one_admin_platform_organization_registry.read_page($1,$2,$3)
$rpc$;

REVOKE ALL ON FUNCTION p6one_admin_platform_organization_registry.read_page(integer,text,text),
 public.p6_admin_platform_organization_registry(integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_platform_organization_registry.read_page(integer,text,text),
 public.p6_admin_platform_organization_registry(integer,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
