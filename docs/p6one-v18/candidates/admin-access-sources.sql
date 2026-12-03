-- Read-only tenant Administration projection. The underlying tables stay closed.
BEGIN;
SET LOCAL lock_timeout = '3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_admin_membership.require_authority(uuid)') IS NULL
 OR to_regprocedure('public.p6_admin_access_sources(uuid,uuid[])') IS NOT NULL
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADMIN_ACCESS_SOURCES_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION public.p6_admin_access_sources(p_tenant uuid, p_recipients uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog AS $read$
DECLARE
 v_role text;
 v_rules jsonb;
 v_permissions jsonb;
BEGIN
 v_role := p6one_admin_membership.require_authority(p_tenant);
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin')
 THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
 IF cardinality(p_recipients) IS NULL OR cardinality(p_recipients) NOT BETWEEN 1 AND 50
 OR array_position(p_recipients,NULL) IS NOT NULL
 OR (SELECT count(DISTINCT id) FROM unnest(p_recipients) AS t(id)) <> cardinality(p_recipients)
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;

 IF EXISTS (SELECT FROM unnest(p_recipients) AS t(id) WHERE NOT EXISTS (
   SELECT FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=t.id
 )) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.created_at DESC,g.id),'[]'::jsonb) INTO v_rules
 FROM (
  SELECT id,organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at,ends_at,revoked_at,created_at
  FROM public.canonical_access_grants WHERE organization_id=p_tenant AND user_id=ANY(p_recipients)
  ORDER BY created_at DESC,id LIMIT 251
 ) g;
 SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.role_key,p.module_key,p.permission_key),'[]'::jsonb) INTO v_permissions
 FROM (
  SELECT DISTINCT role_key,module_key,permission_key FROM public.canonical_role_permissions
  WHERE role_key IN (
   SELECT CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' WHEN 'user' THEN 'member' ELSE role END
   FROM public.organization_members WHERE organization_id=p_tenant AND user_id=ANY(p_recipients)
  )
  ORDER BY role_key,module_key,permission_key LIMIT 1001
 ) p;
 RETURN jsonb_build_object('organization_id',p_tenant,'rules',v_rules,'role_permissions',v_permissions);
END
$read$;
REVOKE ALL ON FUNCTION public.p6_admin_access_sources(uuid,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_access_sources(uuid,uuid[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
