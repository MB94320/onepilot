BEGIN;
-- Extend the existing guarded read projection; no second register of reservations.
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
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name) FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status) ORDER BY a.code) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'));
END $$;

CREATE FUNCTION p6one_delivery.project_closeout_status_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE detail jsonb;
BEGIN
 IF lower(NEW.status) IN ('closed','completed') AND lower(OLD.status) NOT IN ('closed','completed') THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.organization_id::text||':'||NEW.id::text,613));
  detail:=public.p6_project_record_detail(NEW.organization_id,NEW.id);
  IF NOT coalesce((detail->'closeout'->>'canClose')::boolean,false) THEN RAISE EXCEPTION 'PROJECT_CLOSEOUT_NOT_AUTHORIZED';END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.project_closeout_status_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER p6_closeout_status_guard BEFORE UPDATE OF status ON public.project_projects FOR EACH ROW EXECUTE FUNCTION p6one_delivery.project_closeout_status_guard();
COMMIT;
