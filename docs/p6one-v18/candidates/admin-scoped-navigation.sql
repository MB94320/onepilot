-- Navigation over the signed-in actor's existing WBS READ grants.
-- This projection neither assigns a right nor authorizes a data request.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_scoped_navigation(uuid)') IS NOT NULL
 OR to_regprocedure('public.p6_planning_read_context(uuid,uuid)') IS NULL
 OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
 OR to_regprocedure('p6one_admin_access_delegation.provenance(uuid,uuid)') IS NULL
 OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL
 OR NOT EXISTS (SELECT FROM pg_class WHERE oid='public.canonical_access_grants'::regclass AND relrowsecurity)
 THEN RAISE EXCEPTION 'SCOPED_NAVIGATION_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION public.p6_scoped_navigation(p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $read$
DECLARE
 v_user uuid:=auth.uid();
 v_rows jsonb;
 v_complete boolean;
 v_project_scope_only boolean:=false;
BEGIN
 IF p_tenant IS NULL OR v_user IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
   OR p6one_session_read.require_active(true) IS NULL
   OR public.current_organization_role(p_tenant) IS NULL
 THEN RETURN NULL; END IF;

 WITH authorized AS MATERIALIZED (
  SELECT p.id,p.code,p.name
  FROM public.project_projects p
  WHERE p.organization_id=p_tenant AND p.archived_at IS NULL
    AND EXISTS (
      SELECT FROM public.canonical_access_grants g
      WHERE g.organization_id=p_tenant AND g.user_id=v_user AND g.scope_id=p.id
        AND g.module_key='projects' AND g.permission_key='READ' AND g.scope_key='projects.planning'
        AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp()
        AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
     )
    AND public.p6_planning_read_context(p_tenant,p.id) IS NOT NULL
  ORDER BY p.code,p.id
  LIMIT 51
 ), first_page AS (
   SELECT id,code,name FROM authorized ORDER BY code,id LIMIT 50
 )
 SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('scope','projects.planning','project_id',id,'code',code,'name',name)
       ORDER BY code,id) FROM first_page),'[]'::jsonb), (SELECT count(*)<=50 FROM authorized)
 INTO v_rows,v_complete;

 IF jsonb_array_length(v_rows)>0 OR EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=v_user AND g.scope_id IS NOT NULL
     AND g.module_key='projects' AND g.permission_key='READ' AND g.scope_key='projects.planning'
     AND g.effect='allow' AND p6one_admin_access_delegation.provenance(p_tenant,g.id)
 ) THEN
   v_project_scope_only:=NOT EXISTS (
    SELECT FROM public.project_projects p
    WHERE p.organization_id=p_tenant AND p.archived_at IS NULL
      AND public.p6one_authorize(p_tenant,'projects','READ','project',p.id) IS TRUE
   );
 END IF;

 RETURN jsonb_build_object('organization_id',p_tenant,'destinations',v_rows,
  'complete',v_complete,'project_scope_only',v_project_scope_only);
EXCEPTION WHEN insufficient_privilege THEN RETURN NULL;
END
$read$;
REVOKE ALL ON FUNCTION public.p6_scoped_navigation(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_scoped_navigation(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
