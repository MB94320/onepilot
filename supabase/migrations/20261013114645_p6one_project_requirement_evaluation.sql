-- Local QA forward delta. One requirement ID from AVV through delivery.
BEGIN;
ALTER TABLE p6one_delivery.business_requirements ALTER COLUMN opportunity_id DROP NOT NULL;
ALTER TABLE p6one_delivery.business_requirements ADD CONSTRAINT requirement_parent_required CHECK(opportunity_id IS NOT NULL OR project_id IS NOT NULL);
ALTER TABLE p6one_delivery.business_requirements
 ADD COLUMN category text NOT NULL DEFAULT 'functional' CHECK(category IN ('functional','technical','quality','contractual','documentation','other')),
 ADD COLUMN criticality text NOT NULL DEFAULT 'normal' CHECK(criticality IN ('normal','major','critical')),
 ADD COLUMN company_response text NOT NULL DEFAULT '',
 ADD COLUMN treatment_status text NOT NULL DEFAULT 'unprocessed' CHECK(treatment_status IN ('unprocessed','analyzed','in_progress','treated')),
 ADD COLUMN conformity text NOT NULL DEFAULT 'unassessed' CHECK(conformity IN ('unassessed','compliant','partial','non_compliant','not_applicable')),
 ADD COLUMN evidence_reference text NOT NULL DEFAULT '',
 ADD COLUMN project_comment text NOT NULL DEFAULT '',
 ADD COLUMN owner_resource_id uuid REFERENCES public.hr_employees(id),
 ADD COLUMN task_id uuid REFERENCES public.project_tasks(id),
 ADD COLUMN deliverable_id uuid REFERENCES public.project_deliverables(id),
 ADD COLUMN gate_review_id uuid REFERENCES p6one_delivery.gate_reviews(id),
 ADD COLUMN evaluation_revision integer NOT NULL DEFAULT 1 CHECK(evaluation_revision>0);
CREATE UNIQUE INDEX requirement_project_code ON p6one_delivery.business_requirements(organization_id,project_id,code) WHERE project_id IS NOT NULL;
CREATE INDEX requirement_owner_ref ON p6one_delivery.business_requirements(owner_resource_id) WHERE owner_resource_id IS NOT NULL;
CREATE INDEX requirement_task_ref ON p6one_delivery.business_requirements(task_id) WHERE task_id IS NOT NULL;
CREATE INDEX requirement_delivery_ref ON p6one_delivery.business_requirements(deliverable_id) WHERE deliverable_id IS NOT NULL;
CREATE INDEX requirement_gate_ref ON p6one_delivery.business_requirements(gate_review_id) WHERE gate_review_id IS NOT NULL;

-- Defense in depth, including writes by other privileged canonical commands.
CREATE FUNCTION p6one_delivery.requirement_project_integrity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.project_id IS NOT NULL THEN
  IF (NEW.organization_id,NEW.project_id,NEW.opportunity_id,NEW.code) IS DISTINCT FROM (OLD.organization_id,OLD.project_id,OLD.opportunity_id,OLD.code) THEN RAISE EXCEPTION 'IMMUTABLE_REQUIREMENT_ORIGIN';END IF;
  IF OLD.opportunity_id IS NOT NULL AND (NEW.title,NEW.description,NEW.acceptance_criteria,NEW.source_reference,NEW.revision) IS DISTINCT FROM (OLD.title,OLD.description,OLD.acceptance_criteria,OLD.source_reference,OLD.revision) THEN RAISE EXCEPTION 'REQUIREMENT_SOURCE_FROZEN';END IF;
 END IF;
 IF NEW.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.opportunity_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=NEW.opportunity_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.owner_resource_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.owner_resource_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.task_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_tasks WHERE id=NEW.task_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id AND archived_at IS NULL) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.deliverable_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_deliverables WHERE id=NEW.deliverable_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id AND archived_at IS NULL AND (NEW.task_id IS NULL OR task_id=NEW.task_id)) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.gate_review_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE id=NEW.gate_review_id AND organization_id=NEW.organization_id AND ((target_type='project' AND target_id=NEW.project_id) OR (target_type='deliverable' AND target_id=NEW.deliverable_id))) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.requirement_project_integrity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER requirement_project_integrity BEFORE INSERT OR UPDATE ON p6one_delivery.business_requirements FOR EACH ROW EXECUTE FUNCTION p6one_delivery.requirement_project_integrity();

-- Private master has no direct application table grant. Existing project READ /
-- WRITE policy remains authoritative; these scoped RPCs do not grant any role.
CREATE FUNCTION p6one_delivery.project_requirement_detail(p_tenant uuid,p_project uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE can_write boolean:=false;model jsonb;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF EXISTS(SELECT 1 FROM public.project_projects WHERE id=p_project AND organization_id=p_tenant AND (status IN ('closed','cancelled','archived') OR archived_at IS NOT NULL)) THEN can_write:=false;END IF;
 SELECT jsonb_build_object('canWrite',can_write,
 'requirements',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.code) FROM p6one_delivery.business_requirements r WHERE organization_id=p_tenant AND project_id=p_project),'[]'),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name) FROM public.hr_employees e WHERE organization_id=p_tenant),'[]'),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'label',t.code||' · '||t.name) ORDER BY t.code) FROM public.project_tasks t WHERE organization_id=p_tenant AND project_id=p_project AND archived_at IS NULL),'[]'),
 'deliverables',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'label',d.code||' · '||d.name,'task_id',d.task_id,'validation',d.internal_validation_status,'acceptance',d.acceptance_decision,'acceptance_date',d.accepted_date,'evidence',d.evidence_url) ORDER BY d.code) FROM public.project_deliverables d WHERE organization_id=p_tenant AND project_id=p_project AND archived_at IS NULL),'[]'),
 'gates',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'label',t.title||' · '||coalesce(r.decision,'En préparation'),'target_type',r.target_type,'target_id',r.target_id) ORDER BY r.created_at DESC) FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND ((r.target_type='project' AND r.target_id=p_project) OR (r.target_type='deliverable' AND EXISTS(SELECT 1 FROM public.project_deliverables d WHERE d.id=r.target_id AND d.organization_id=p_tenant AND d.project_id=p_project)))),'[]')) INTO model;
 RETURN model;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.project_requirement_detail(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.project_requirement_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_project_requirement_detail(p_tenant uuid,p_project uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.project_requirement_detail(p_tenant,p_project) $$;
REVOKE ALL ON FUNCTION public.p6_project_requirement_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_requirement_detail(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_delivery.project_requirement_command(p_tenant uuid,p_project uuid,p_request uuid,p_payload jsonb,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior p6one_delivery.commands%ROWTYPE;body jsonb;old_data jsonb;new_data jsonb;result jsonb;item uuid;old_row p6one_delivery.business_requirements%ROWTYPE;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');
 IF auth.uid() IS NULL OR p_request IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(p_payload::text)>20000 OR length(coalesce(p_reason,''))>2000 OR btrim(coalesce(p_reason,''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE k NOT IN ('id','evaluationRevision','title','description','acceptanceCriteria','sourceReference','category','criticality','companyResponse','treatmentStatus','conformity','evidenceReference','comment','ownerResourceId','taskId','deliverableId','gateReviewId')) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'project',p_project);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('project',p_project,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>'SAVE_PROJECT_REQUIREMENT' OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 IF EXISTS(SELECT 1 FROM public.project_projects WHERE id=p_project AND organization_id=p_tenant AND (status IN ('closed','cancelled','archived') OR archived_at IS NOT NULL)) THEN RAISE EXCEPTION 'PROJECT_RECORD_LOCKED';END IF;
 IF p_payload->>'category' IS NULL OR p_payload->>'category' NOT IN ('functional','technical','quality','contractual','documentation','other')
 OR p_payload->>'criticality' IS NULL OR p_payload->>'criticality' NOT IN ('normal','major','critical')
 OR p_payload->>'treatmentStatus' IS NULL OR p_payload->>'treatmentStatus' NOT IN ('unprocessed','analyzed','in_progress','treated')
 OR p_payload->>'conformity' IS NULL OR p_payload->>'conformity' NOT IN ('unassessed','compliant','partial','non_compliant','not_applicable') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload->>'conformity' IN ('compliant','not_applicable') AND (btrim(coalesce(p_payload->>'companyResponse',''))='' OR btrim(coalesce(p_payload->>'evidenceReference',''))='') THEN RAISE EXCEPTION 'REQUIREMENT_PROOF_REQUIRED';END IF;
 IF p_payload->>'treatmentStatus'='unprocessed' AND p_payload->>'conformity'<>'unassessed' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 item:=nullif(p_payload->>'id','')::uuid;
 IF item IS NOT NULL THEN
  SELECT * INTO old_row FROM p6one_delivery.business_requirements WHERE id=item AND organization_id=p_tenant AND project_id=p_project FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  old_data:=to_jsonb(old_row);
  IF (p_payload->>'evaluationRevision')::integer IS DISTINCT FROM old_row.evaluation_revision THEN RAISE EXCEPTION 'STALE_REQUIREMENT_EVALUATION';END IF;
  IF old_row.opportunity_id IS NOT NULL AND (p_payload ? 'title' OR p_payload ? 'description' OR p_payload ? 'acceptanceCriteria' OR p_payload ? 'sourceReference') THEN RAISE EXCEPTION 'REQUIREMENT_SOURCE_FROZEN';END IF;
 ELSE
  IF btrim(coalesce(p_payload->>'title',''))='' OR btrim(coalesce(p_payload->>'acceptanceCriteria',''))='' OR btrim(coalesce(p_payload->>'sourceReference',''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  INSERT INTO p6one_delivery.business_requirements(organization_id,project_id,code,title,description,acceptance_criteria,source_reference,created_by,updated_by)
  VALUES(p_tenant,p_project,p6one_delivery.next_number(p_tenant,'req'),btrim(p_payload->>'title'),coalesce(p_payload->>'description',''),btrim(p_payload->>'acceptanceCriteria'),btrim(p_payload->>'sourceReference'),auth.uid(),auth.uid()) RETURNING id INTO item;
 END IF;
 IF old_row.id IS NOT NULL AND old_row.opportunity_id IS NULL THEN
  IF btrim(coalesce(p_payload->>'title',''))='' OR btrim(coalesce(p_payload->>'acceptanceCriteria',''))='' OR btrim(coalesce(p_payload->>'sourceReference',''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  UPDATE p6one_delivery.business_requirements SET title=btrim(p_payload->>'title'),description=coalesce(p_payload->>'description',''),acceptance_criteria=btrim(p_payload->>'acceptanceCriteria'),source_reference=btrim(p_payload->>'sourceReference'),revision=revision+1 WHERE id=item;
 END IF;
 UPDATE p6one_delivery.business_requirements SET category=p_payload->>'category',criticality=p_payload->>'criticality',company_response=coalesce(p_payload->>'companyResponse',''),treatment_status=p_payload->>'treatmentStatus',conformity=p_payload->>'conformity',evidence_reference=coalesce(p_payload->>'evidenceReference',''),project_comment=coalesce(p_payload->>'comment',''),owner_resource_id=nullif(p_payload->>'ownerResourceId','')::uuid,task_id=nullif(p_payload->>'taskId','')::uuid,deliverable_id=nullif(p_payload->>'deliverableId','')::uuid,gate_review_id=nullif(p_payload->>'gateReviewId','')::uuid,evaluation_revision=CASE WHEN old_data IS NULL THEN 1 ELSE evaluation_revision+1 END,updated_by=auth.uid(),updated_at=statement_timestamp() WHERE id=item RETURNING to_jsonb(business_requirements.*) INTO new_data;
 result:=jsonb_build_object('id',item,'evaluationRevision',new_data->'evaluation_revision');
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,'SAVE_PROJECT_REQUIREMENT',body,result);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata) VALUES(auth.uid(),p_tenant,'SAVE_PROJECT_REQUIREMENT','project',p_project,'success',jsonb_build_object('object_id',item,'reason',btrim(p_reason),'before',old_data,'after',new_data,'request_id',p_request,'source','CANONICAL_REQUIREMENT_PROJECT_EVALUATION'));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.project_requirement_command(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.project_requirement_command(uuid,uuid,uuid,jsonb,text) TO authenticated;
CREATE FUNCTION public.p6_project_requirement_command(p_tenant uuid,p_project uuid,p_request uuid,p_payload jsonb,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.project_requirement_command(p_tenant,p_project,p_request,p_payload,p_reason) $$;
REVOKE ALL ON FUNCTION public.p6_project_requirement_command(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_requirement_command(uuid,uuid,uuid,jsonb,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
