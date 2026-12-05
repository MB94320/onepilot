-- Held for review. The live calculation is never available to callers of this RPC.
-- Requires an approved immutable-publication reader and the exact Absences contract.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $depends$
BEGIN
 IF to_regprocedure('p6one_project_capacity_private.project_absence_published(uuid,uuid,date)') IS NULL
    OR to_regprocedure('p6one_admin_access_delegation.project_submodule_read(uuid,uuid,text)') IS NULL
    OR NOT EXISTS(SELECT FROM p6one_admin_access_delegation.project_submodule_contracts() c
      WHERE c.scope_key='resources.absences' AND c.module_key='resources' AND c.permission_key='READ')
 THEN RAISE EXCEPTION 'PROJECT_ABSENCE_SIGNAL_DEPENDENCY_MISSING'; END IF;
END $depends$;
CREATE FUNCTION public.p6one_project_absence_signal(p_tenant uuid,p_project uuid,p_month date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $consumer$
DECLARE v_signal jsonb;
BEGIN
 IF auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
    OR p6one_admin_access_delegation.project_submodule_read(p_tenant,p_project,'resources.absences') IS NOT TRUE
 THEN RAISE EXCEPTION 'RESOURCE_READ_DENIED' USING ERRCODE='42501'; END IF;
 v_signal:=p6one_project_capacity_private.project_absence_published(p_tenant,p_project,p_month);
 IF v_signal->>'projectId' IS DISTINCT FROM p_project::text
    OR v_signal->'periodMonth' IS DISTINCT FROM to_jsonb(p_month)
    OR v_signal->>'status' IS NULL OR v_signal->>'status' NOT IN ('observed','unavailable')
 THEN RAISE EXCEPTION 'PROJECT_ABSENCE_SIGNAL_UNAVAILABLE'; END IF;
 RETURN jsonb_build_object('projectId',p_project,'periodMonth',p_month,'status',v_signal->>'status');
END $consumer$;
REVOKE ALL ON FUNCTION public.p6one_project_absence_signal(uuid,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_project_absence_signal(uuid,uuid,date) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
