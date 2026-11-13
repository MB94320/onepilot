-- Canonical DOCUMENT extension only; same project WRITE/APPROVE, no new grants.
-- Existing validated versions are never backfilled or rewritten.
BEGIN;
ALTER TABLE p6one_delivery.project_governance_versions DROP CONSTRAINT project_governance_versions_kind_check;
ALTER TABLE p6one_delivery.project_governance_versions ADD CONSTRAINT project_governance_versions_kind_check CHECK(kind IN ('KOM','RDL','RETEX','BASELINE'));
CREATE OR REPLACE FUNCTION p6one_delivery.governance_snapshot(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('schemaVersion',2,'capturedAt',clock_timestamp(),
 'project',jsonb_build_object('id',p.id,'code',p.code,'name',p.name,'description',p.description,'startDate',p.start_date,'endDate',p.end_date,'sourceId',p.source_id,'opportunityId',p.opportunity_id),
 'budget',jsonb_build_object('currency',p.currency,'budget',p.budget_amount,'sold',p.sold_amount,'baselineBudget',p.baseline_budget),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'code',t.code,'wbs',t.wbs_code,'name',t.name,'startDate',t.start_date,'dueDate',t.due_date,'plannedHours',t.planned_hours,'responsibleId',t.assignee_employee_id) ORDER BY t.wbs_code,t.id) FROM public.project_tasks t WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL),'[]'),
 'dependencies',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'predecessor',d.predecessor_task_id,'successor',d.successor_task_id,'type',d.dependency_type,'lagDays',d.lag_days) ORDER BY d.id) FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=p_project),'[]'),
 'milestones',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'code',m.code,'name',m.name,'plannedDate',m.planned_date,'forecastDate',m.forecast_date,'status',m.status,'ownerId',m.owner_employee_id) ORDER BY m.code,m.id) FROM public.project_milestones m WHERE m.organization_id=p_tenant AND m.project_id=p_project AND m.archived_at IS NULL),'[]'),
 'deliverables',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'code',d.code,'name',d.name,'taskId',d.task_id,'milestoneId',d.milestone_id,'plannedDate',d.planned_date,'replannedDate',d.replanned_date,'status',d.status,'acceptanceCriteria',d.acceptance_criteria) ORDER BY d.code,d.id) FROM public.project_deliverables d WHERE d.organization_id=p_tenant AND d.project_id=p_project AND d.archived_at IS NULL),'[]'),
 'staffing',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'taskId',s.task_id,'needId',s.staffing_need_id,'resourceId',s.employee_id,'startDate',s.start_date,'endDate',s.end_date,'hours',s.planned_hours,'allocation',s.allocation_percent,'status',s.assignment_status) ORDER BY s.id) FROM public.project_staffing_assignments s WHERE s.organization_id=p_tenant AND s.project_id=p_project),'[]'),
 'requirements',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'title',r.title,'revision',r.revision,'sourceReference',r.source_reference,'acceptanceCriteria',r.acceptance_criteria) ORDER BY r.code,r.id) FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.project_id=p_project),'[]'),
 'risks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'title',r.title,'status',r.status,'probability',r.probability,'impact',r.impact,'residualProbability',r.residual_probability,'residualImpact',r.residual_impact) ORDER BY r.id) FROM public.project_risks r WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.archived_at IS NULL),'[]'),
 'financePeriods',coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'start',f.period_start,'end',f.period_end,'baselineBudget',f.baseline_budget,'forecastSales',f.forecast_production_amount,'forecastCost',f.forecast_cost_amount,'forecastInvoice',f.forecast_invoice_amount,'invoiced',f.invoiced_amount,'actualCost',f.actual_cost) ORDER BY f.period_start,f.id) FROM public.project_financial_periods f WHERE f.organization_id=p_tenant AND f.project_id=p_project AND f.archived_at IS NULL),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status,'ownerId',a.owner_employee_id,'dueDate',a.due_date) ORDER BY a.code,a.id) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'),
 'launchReview',(SELECT jsonb_build_object('id',r.id,'decision',r.decision,'score',r.score,'actorId',r.reviewer_id,'decidedAt',r.decided_at,'reason',r.reason) FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='LAUNCH' ORDER BY r.created_at DESC,r.id DESC LIMIT 1))
 FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project;
$$;
CREATE OR REPLACE FUNCTION p6one_delivery.governance_command(p_tenant uuid, p_operation text, p_request uuid, p_target uuid, p_payload jsonb, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE item p6one_delivery.project_governance_versions%ROWTYPE;prior p6one_delivery.commands%ROWTYPE;
 project_ref uuid;new_id uuid;doc_id uuid;next_version integer;kind_value text;content_value jsonb;before_value jsonb;body jsonb;outcome jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_tenant IS NULL OR p_request IS NULL OR p_target IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR length(p_payload::text)>90000 OR btrim(coalesce(p_reason,''))='' OR length(p_reason)>2000 OR p_operation IS NULL
 OR p_operation NOT IN ('CREATE_PROJECT_RECORD','REVISE_PROJECT_RECORD','SAVE_PROJECT_RECORD','VALIDATE_PROJECT_RECORD') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation='CREATE_PROJECT_RECORD' THEN project_ref:=p_target;
 ELSE SELECT * INTO item FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND id=p_target;project_ref:=item.project_id;END IF;
 PERFORM p6one_delivery.target_guard(p_tenant,'project',project_ref,CASE WHEN p_operation='VALIDATE_PROJECT_RECORD' THEN 'APPROVE' ELSE 'WRITE' END);
 PERFORM p6one_delivery.lock_target(p_tenant,'project',project_ref);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>p_operation OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 IF p_operation<>'CREATE_PROJECT_RECORD' THEN SELECT * INTO item FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND id=p_target FOR UPDATE;before_value:=to_jsonb(item);END IF;
 IF p_operation IN ('CREATE_PROJECT_RECORD','REVISE_PROJECT_RECORD') THEN
  IF p_operation='CREATE_PROJECT_RECORD' THEN
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)x WHERE x NOT IN ('kind','content')) OR p_payload->>'kind' IS NULL OR p_payload->>'kind' NOT IN ('KOM','RDL','RETEX','BASELINE') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   kind_value:=p_payload->>'kind';content_value:=coalesce(p_payload->'content','{}');
   IF EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND project_id=project_ref AND kind=kind_value) THEN RAISE EXCEPTION 'GOVERNANCE_EXISTS_REVISE';END IF;
   INSERT INTO public.platform_document_catalog(organization_id,code,title,module_key,phase,category,file_format,version,status,source_reference,tags)
   VALUES(p_tenant,p6one_delivery.next_number(p_tenant,'document'),kind_value||' · '||(SELECT code FROM public.project_projects WHERE id=project_ref),'projects',CASE WHEN kind_value='RETEX' THEN 'closure' ELSE 'launch' END,'record','JSON','1','draft',project_ref::text,ARRAY['project-governance',kind_value]) RETURNING id INTO doc_id;
  ELSE
   IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   doc_id:=item.document_id;kind_value:=item.kind;content_value:=item.content;
  END IF;
  PERFORM p6one_delivery.governance_validate_content(p_tenant,project_ref,content_value,false);
  SELECT coalesce(max(version),0)+1 INTO next_version FROM p6one_delivery.project_governance_versions WHERE organization_id=p_tenant AND project_id=project_ref AND kind=kind_value;
  INSERT INTO public.document_versions(organization_id,document_id,version_number,metadata,classification,status)
  VALUES(p_tenant,doc_id,next_version,jsonb_build_object('projectId',project_ref,'recordKind',kind_value),'internal','ACTIVE') RETURNING id INTO new_id;
  INSERT INTO p6one_delivery.project_governance_versions(id,document_id,organization_id,project_id,kind,version,source_version_id,content,snapshot,created_by,updated_by,reason)
  VALUES(new_id,doc_id,p_tenant,project_ref,kind_value,next_version,item.id,content_value,p6one_delivery.governance_snapshot(p_tenant,project_ref),auth.uid(),auth.uid(),btrim(p_reason));
 ELSE
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)x WHERE x NOT IN ('revision','content'))
  OR jsonb_typeof(p_payload->'revision') IS DISTINCT FROM 'number' OR (p_payload->>'revision')::integer<>item.revision THEN RAISE EXCEPTION 'GOVERNANCE_STALE_REVISION';END IF;
  IF item.status<>'DRAFT' THEN RAISE EXCEPTION 'GOVERNANCE_IMMUTABLE_REVISE';END IF;
  IF p_operation='SAVE_PROJECT_RECORD' THEN
   PERFORM p6one_delivery.governance_validate_content(p_tenant,project_ref,p_payload->'content',false);
   UPDATE p6one_delivery.project_governance_versions SET content=p_payload->'content' WHERE id=item.id;
  ELSE
   IF p_payload?'content' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   PERFORM p6one_delivery.governance_validate_content(p_tenant,project_ref,item.content,true);
   IF item.kind='RETEX' AND btrim(coalesce(item.content->>'lessons',''))='' THEN RAISE EXCEPTION 'GOVERNANCE_INCOMPLETE';END IF;
   IF item.kind='BASELINE' AND NOT coalesce((SELECT r.decision IN ('GO','CONDITIONAL_GO') FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=project_ref AND t.kind='LAUNCH' ORDER BY r.created_at DESC,r.id DESC LIMIT 1),false) THEN RAISE EXCEPTION 'PROJECT_BASELINE_LAUNCH_REQUIRED';END IF;
   UPDATE p6one_delivery.project_governance_versions SET status='VALIDATED',validated_by=auth.uid(),validated_at=statement_timestamp() WHERE id=item.id;
  END IF;
  UPDATE p6one_delivery.project_governance_versions SET revision=revision+1,snapshot=p6one_delivery.governance_snapshot(p_tenant,project_ref),updated_by=auth.uid(),updated_at=statement_timestamp(),reason=btrim(p_reason) WHERE id=item.id;
  new_id:=item.id;
 END IF;
 UPDATE public.platform_document_catalog SET version=v.version::text,status=CASE WHEN v.status='VALIDATED' THEN 'approved' ELSE 'draft' END,updated_at=statement_timestamp()
 FROM p6one_delivery.project_governance_versions v WHERE v.id=new_id AND public.platform_document_catalog.id=v.document_id;
 outcome:=jsonb_build_object('id',new_id);
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,p_operation,body,outcome);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 SELECT auth.uid(),p_tenant,p_operation,'project_record',new_id,'success',jsonb_build_object('projectId',project_ref,'reason',btrim(p_reason),'requestId',p_request,'before',before_value,'after',to_jsonb(v)) FROM p6one_delivery.project_governance_versions v WHERE id=new_id;
 RETURN outcome;
END $function$;
COMMIT;
