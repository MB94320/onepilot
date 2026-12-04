-- Resolve exact tenant/object membership through the existing private object checker.
-- Project archive policies remain distinct and are selected by each existing caller.
-- The catalogue of delegable tuples and all authorization gates are unchanged.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
  ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','a9f12e8858785333ab8fbdc680724004'),
  ('p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)','f707db4d16ef3d204a5f1a16ff0a2722'),
  ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','32cc89011c9d78076023caf9aba2e0b3'),
  ('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)','fa6ba560914ed8b766603f12d7f5c3bd'),
  ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','d5f0fbf6f82d50c8fbd76a70adec2875')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash)
 OR NOT EXISTS (
  SELECT FROM pg_proc f WHERE f.oid=to_regprocedure('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)')
   AND NOT f.prosecdef AND f.proowner='postgres'::regrole
   AND NOT has_function_privilege('authenticated',f.oid,'EXECUTE')
   AND NOT has_function_privilege('anon',f.oid,'EXECUTE')
   AND NOT has_function_privilege('service_role',f.oid,'EXECUTE')
 )
 THEN RAISE EXCEPTION 'ADM_EXACT_OBJECT_BASELINE_DRIFT'; END IF;
END
$verify$;
DO $patch$
DECLARE change record; definition text;
BEGIN
 FOR change IN SELECT * FROM (VALUES
  (1,'p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',$before$SELECT CASE p_type WHEN 'published_sales_order' THEN EXISTS ($before$,$after$SELECT CASE
 WHEN p_type IN ('project','active_project') THEN EXISTS (
  SELECT FROM public.project_projects p
  WHERE p.organization_id=p_tenant AND p.id=p_object
    AND (p_type='project' OR p.archived_at IS NULL)
 )
 WHEN p_type='published_sales_order' THEN EXISTS ($after$),
  (2,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$OR p_scope_id IS NULL OR NOT EXISTS (
   SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id
     AND (public.p6one_authorize(p_tenant,'projects','READ','project',p_scope_id) IS TRUE
       OR (p_scope='project' AND public.p6one_authorize(p_tenant,'finance','READ','project',p_scope_id) IS TRUE))
 ) OR NOT EXISTS ($before$,$after$OR p_scope_id IS NULL
 OR p6one_admin_access_delegation.business_object_exists(p_tenant,'project',p_scope_id) IS NOT TRUE
 OR NOT (public.p6one_authorize(p_tenant,'projects','READ','project',p_scope_id) IS TRUE
       OR (p_scope='project' AND public.p6one_authorize(p_tenant,'finance','READ','project',p_scope_id) IS TRUE))
 OR NOT EXISTS ($after$),
  (3,'p6one_admin_access_delegation.object_options(uuid,uuid,text,uuid)',$before$AND ((reviewed.permission_key<>'APPROVE' AND NOT contracts.require_live_project) OR EXISTS (
       SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_scope_id AND p.archived_at IS NULL
     ))$before$,$after$AND ((reviewed.permission_key<>'APPROVE' AND NOT contracts.require_live_project)
       OR p6one_admin_access_delegation.business_object_exists(p_tenant,'active_project',p_scope_id))$after$),
  (4,'p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',$before$IF NOT FOUND OR NOT EXISTS(SELECT FROM public.project_projects p
      WHERE p.organization_id=p_tenant AND p.id=p_object AND p.archived_at IS NULL)$before$,$after$IF NOT FOUND OR p6one_admin_access_delegation.business_object_exists(p_tenant,'active_project',p_object) IS NOT TRUE$after$),
  (5,'p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)',$before$AND EXISTS(SELECT FROM public.project_projects p
     WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)$before$,$after$AND p6one_admin_access_delegation.business_object_exists(p_tenant,'active_project',p_project)$after$),
  (6,'p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)',$before$OR (NOT v_tenant_scope AND NOT v_business_scope AND NOT EXISTS (SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=v_scope_id
          AND ((v_permission<>'APPROVE' AND NOT EXISTS (
            SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.require_live_project
          )) OR p.archived_at IS NULL)))$before$,$after$OR (NOT v_tenant_scope AND NOT v_business_scope AND p6one_admin_access_delegation.business_object_exists(
          p_tenant,
          CASE WHEN v_permission<>'APPROVE' AND NOT EXISTS (
            SELECT FROM p6one_admin_access_delegation.project_consumer_scopes() c WHERE c.scope_key=v_scope AND c.require_live_project
          ) THEN 'project' ELSE 'active_project' END,
          v_scope_id) IS NOT TRUE)$after$)
 ) edits(sequence,signature,old_value,new_value) ORDER BY sequence
 LOOP
   definition:=pg_get_functiondef(change.signature::regprocedure);
   IF cardinality(string_to_array(definition,change.old_value)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_EXACT_OBJECT_ANCHOR_DRIFT %',change.sequence; END IF;
   EXECUTE replace(definition,change.old_value,change.new_value);
 END LOOP;
END
$patch$;
COMMIT;
