-- Evaluate the authoritative tenant delegation catalogue once per profile read.
-- Existing membership checks, privileges, plans, records and public result shapes remain authoritative.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS (
  SELECT FROM (VALUES
   ('p6one_admin_project_roles.catalog(uuid)','b0752441289fc76511785dc0a1bf023d'),
   ('public.p6_admin_project_role_profiles(uuid,uuid)','bc47e95acd62bffffc4ba2d0cd2b857e'),
   ('p6one_admin_project_roles.responsibilities_available(uuid)','42d7ac50d83cb98e2050a9dcc68bf8e5'),
   ('p6one_admin_access_delegation.options(uuid)','730df49b8f5fc3681376ac87be2f6ea5')
  ) expected(signature,body_hash)
  LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
  WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM_PROJECT_ROLE_CATALOGUE_BASELINE_DRIFT'; END IF;
END $verify$;
CREATE FUNCTION p6one_admin_project_roles.catalog_from_options(p_tenant uuid,p_options jsonb)
 RETURNS jsonb
 LANGUAGE sql STABLE SECURITY INVOKER
 SET search_path=pg_catalog
AS $projection$
 SELECT jsonb_build_object('organization_id',p_tenant,'profiles',coalesce(jsonb_agg(to_jsonb(entries) ORDER BY entries.role_key),'[]'::jsonb))
 FROM (
   SELECT r.role_key,CASE WHEN r.role_key='member' THEN ARRAY['external'] ELSE ARRAY['member','external'] END AS eligible_primary_roles,
     (SELECT jsonb_agg(to_jsonb(permission) ORDER BY permission.module_key)
       FROM p6one_admin_project_roles.permissions(r.role_key) permission) AS permissions
   FROM public.canonical_role_registry r
   WHERE r.role_key IN ('member','manager') AND NOT r.platform_role
     AND (SELECT count(*) FROM p6one_admin_project_roles.permissions(r.role_key))=2
     AND NOT EXISTS (
       SELECT FROM p6one_admin_project_roles.permissions(r.role_key) permission
       WHERE NOT EXISTS (
         SELECT FROM jsonb_to_recordset(p_options)
           options(module_key text,permission_key text,scope_key text)
         WHERE options.module_key=permission.module_key AND options.permission_key=permission.permission_key
           AND options.scope_key=permission.scope_key
       )
     )
 ) entries

$projection$;
REVOKE ALL ON FUNCTION p6one_admin_project_roles.catalog_from_options(uuid,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION p6one_admin_project_roles.catalog(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
 PERFORM p6one_admin_access_delegation.require_admin(p_tenant);
 RETURN p6one_admin_project_roles.catalog_from_options(
  p_tenant,p6one_admin_access_delegation.options(p_tenant)->'options');
END
$function$;

CREATE OR REPLACE FUNCTION public.p6_admin_project_role_profiles(p_tenant uuid, p_recipient uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
 v_assignments jsonb;
 v_catalog jsonb;
 v_options jsonb;
BEGIN
 v_assignments:=p6one_admin_project_roles.list_with_responsibilities(p_tenant,p_recipient);
 v_options:=p6one_admin_access_delegation.options(p_tenant)->'options';
 v_catalog:=p6one_admin_project_roles.catalog_from_options(p_tenant,v_options);
 IF EXISTS (
  SELECT FROM jsonb_to_recordset(v_options) option(module_key text,permission_key text,scope_key text)
  WHERE option.module_key='projects' AND option.permission_key='READ' AND option.scope_key='project'
 ) THEN
  v_catalog:=jsonb_set(v_catalog,'{profiles}',v_catalog->'profiles'||jsonb_build_array(
    jsonb_build_object('role_key','project_director','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_director' AND v_options
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key)))),
    jsonb_build_object('role_key','project_manager','eligible_primary_roles',ARRAY['member','manager'],'permissions','[]'::jsonb,
      'governance_option',(SELECT to_jsonb(c) FROM p6one_admin_project_roles.governance_contracts() c
        WHERE c.role_key='project_manager' AND v_options
         @> jsonb_build_array(jsonb_build_object('module_key',c.module_key,'permission_key',c.permission_key,'scope_key',c.scope_key))))
  ));
 END IF;
 RETURN jsonb_build_object('assignments',v_assignments,'catalog',v_catalog);
END
$function$;

COMMIT;