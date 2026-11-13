-- Minimal read projection, guarded by the existing Project authority.
-- This narrow entry requires active membership and entitlement even when a
-- platform authority has a broader canonical exception elsewhere.
BEGIN;
CREATE OR REPLACE FUNCTION public.p6_project_resource_scope(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE snapshot jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_tenant IS NULL OR p_project IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_tenant AND m.user_id=auth.uid()
  AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL
  AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
 ) OR NOT EXISTS(
  SELECT 1 FROM public.platform_subscriptions s JOIN public.canonical_plan_entitlements e ON e.plan_version_id=s.plan_version_id
  WHERE s.organization_id=p_tenant AND s.is_current AND s.status IN ('trialing','active')
  AND e.entitlement_key='module.projects' AND e.enabled
 ) THEN RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 SELECT jsonb_build_object('project',jsonb_build_object('id',p.id,'code',p.code),
  'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'startDate',t.start_date,'dueDate',t.due_date,'plannedHours',t.planned_hours) ORDER BY t.id)
   FROM public.project_tasks t WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL),'[]'::jsonb)
 ) INTO snapshot FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project;
 RETURN jsonb_build_object('currentSnapshot',snapshot,'people',coalesce((
  SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name,e.id)
  FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active
 ),'[]'::jsonb));
EXCEPTION WHEN insufficient_privilege THEN
 RAISE EXCEPTION 'PROJECT_RESOURCE_SCOPE_DENIED' USING ERRCODE='42501';
END $$;
REVOKE ALL ON FUNCTION public.p6_project_resource_scope(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6_project_resource_scope(uuid,uuid) TO authenticated;
COMMIT;
