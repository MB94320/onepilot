-- The existing authenticated governance RPC projects people linked to this project only.
BEGIN;
DO $precondition$
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('p6one_delivery.governance_detail(uuid,uuid)'))) IS DISTINCT FROM '7e4b4057d9e541284709d260f1cd1950'
 THEN RAISE EXCEPTION 'PROJECT_GOVERNANCE_PEOPLE_BASELINE_DRIFT'; END IF;
END
$precondition$;

CREATE OR REPLACE FUNCTION p6one_delivery.governance_detail(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE versions jsonb;can_write boolean:=false;can_approve boolean:=false;closure jsonb;unresolved boolean;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.kind,v.version DESC),'[]') INTO versions FROM p6one_delivery.project_governance_versions v WHERE organization_id=p_tenant AND project_id=p_project;
 SELECT jsonb_build_object('id',r.id,'decision',r.decision,'score',r.score,'createdAt',r.created_at,'reviewerId',r.reviewer_id,'fresh',r.economic_snapshot=p6one_delivery.project_gate_snapshot(p_tenant,p_project,'CLOSURE')) INTO closure
 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='CLOSURE' ORDER BY r.created_at DESC,r.revision DESC,r.id DESC LIMIT 1;
 unresolved:=p6one_delivery.project_closeout_unresolved(p_tenant,p_project);
 RETURN jsonb_build_object('projectRecordsV1',true,'canWrite',can_write,'canApprove',can_approve,'versions',versions,'currentSnapshot',p6one_delivery.governance_snapshot(p_tenant,p_project),
 'closeout',jsonb_build_object('review',closure,'unresolved',unresolved,'canClose',coalesce(closure->>'decision'='GO' AND (closure->>'fresh')::boolean AND NOT unresolved,false)),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name) FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active AND e.id IN (
   SELECT links.person_id FROM public.project_projects p
   CROSS JOIN LATERAL (VALUES(p.project_manager_employee_id),(p.sponsor_employee_id)) links(person_id)
   WHERE p.organization_id=p_tenant AND p.id=p_project
   UNION
   SELECT t.assignee_employee_id FROM public.project_tasks t
   WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL
   UNION
   SELECT a.employee_id FROM public.project_staffing_assignments a
   WHERE a.organization_id=p_tenant AND a.project_id=p_project
     AND a.assignment_status IN ('planned','confirmed','active','completed')
 )),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status) ORDER BY a.code) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'));
END $$;
COMMIT;
