-- Depends on the separately reviewed WBS read delegation candidate.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('public.p6_planning_read_context(uuid,uuid)') IS NOT NULL
 OR NOT EXISTS (
   SELECT FROM pg_proc
   WHERE oid=to_regprocedure('p6one_admin_access_delegation.planning_read(uuid,uuid)')
   AND prosecdef AND provolatile='s'
 ) THEN RAISE EXCEPTION 'PLANNING_READ_CONTEXT_PREREQUISITES'; END IF;
END
$preflight$;

CREATE FUNCTION public.p6_planning_read_context(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $read$
 SELECT jsonb_build_object('id',p.id,'code',p.code,'name',p.name)
 FROM public.project_projects p
 WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL
 AND p6one_admin_access_delegation.planning_read(p_tenant,p_project) IS TRUE
$read$;
REVOKE ALL ON FUNCTION public.p6_planning_read_context(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_planning_read_context(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;