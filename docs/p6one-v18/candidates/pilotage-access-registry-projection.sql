-- Tenant-admin projection for Access and sharing. No policy or grant-table ACL changes.
-- The result covers Pilotage records only. The delegated self-service path is separate.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('p6one_admin_membership.require_authority(uuid)') IS NULL
 OR to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)') IS NULL
 OR to_regprocedure('public.p6_pilotage_access_registry_projection(uuid,integer)') IS NOT NULL
 OR NOT EXISTS (SELECT FROM pg_class WHERE oid='public.platform_access_grants'::regclass AND relrowsecurity)
 OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'PILOTAGE_ACCESS_PROJECTION_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION public.p6_pilotage_access_registry_projection(p_tenant uuid,p_limit integer DEFAULT 1000)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog SET row_security=off AS $read$
DECLARE
 v_role text;
 v_decision jsonb;
 v_result jsonb;
BEGIN
 v_role := p6one_admin_membership.require_authority(p_tenant);
 IF v_role IS NULL OR v_role NOT IN ('tenant_owner','tenant_admin') THEN
   RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';
 END IF;
 v_decision := public.p6one_authorization_decision(p_tenant,'pilotage','READ','accès & partage',NULL);
 IF v_decision->'allowed' IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'ACCESS_REGISTRY_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 1000 THEN
   RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023';
 END IF;

 WITH inspected AS MATERIALIZED (
   SELECT id,employee_id,external_name,external_email,module_key,submodule_keys,permission_matrix,
     access_level,can_export,can_share,status,starts_at,ends_at,archived_at,effect,justification,created_at
   FROM public.platform_access_grants
   WHERE organization_id=p_tenant AND module_key='pilotage'
   ORDER BY created_at DESC,id LIMIT p_limit+1
 ), page AS MATERIALIZED (
   SELECT * FROM inspected ORDER BY created_at DESC,id LIMIT p_limit
 )
 SELECT jsonb_build_object('organization_id',p_tenant,'scope','tenant_pilotage',
   'rules',coalesce((SELECT jsonb_agg(to_jsonb(g)-'created_at' ORDER BY g.created_at DESC,g.id) FROM page g),'[]'::jsonb),
   'complete',(SELECT count(*) FROM inspected)<=p_limit
 ) INTO v_result;
 RETURN v_result;
END
$read$;
REVOKE ALL ON FUNCTION public.p6_pilotage_access_registry_projection(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_pilotage_access_registry_projection(uuid,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
