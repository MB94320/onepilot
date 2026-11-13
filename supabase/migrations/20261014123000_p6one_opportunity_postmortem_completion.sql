-- Local forward delta. Same Opportunity and Action masters, existing command/signatures/ACL/RLS only.
BEGIN;
ALTER TABLE public.commercial_opportunities ADD COLUMN business_postmortem jsonb;
DO $migration$
DECLARE definition text; anchor text; branch text;
BEGIN
 definition:=pg_get_functiondef('p6one_delivery.opportunity_update(uuid,uuid,uuid,jsonb,text)'::regprocedure);
 anchor:='IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN (''title'',''description'',''probability'',''amount'',''estimatedCost'',''closeDate'',''currency'',''stage'',''status'',''outcome'',''outcomeDetails''))';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_COMMAND_ANCHOR_CHANGED';END IF;
 definition:=replace(definition,anchor,replace(anchor,'''outcomeDetails''','''outcomeDetails'',''postMortem'',''postMortemRevision'',''closePostMortem'',''postMortemActions'''));
 anchor:='reviewed:=EXISTS';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_COMMAND_ANCHOR_CHANGED';END IF;
 branch:=$branch$
 IF p_payload?'postMortem' THEN
  PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'APPROVE');
  IF before_row.commercial_outcome IS NULL OR before_row.commercial_outcome NOT IN ('lost','abandoned') THEN RAISE EXCEPTION 'POSTMORTEM_UNSUCCESSFUL_REQUIRED';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('postMortem','postMortemRevision','closePostMortem','postMortemActions')) OR
    jsonb_typeof(p_payload->'postMortem') IS DISTINCT FROM 'object' OR
    jsonb_typeof(p_payload->'postMortemRevision') IS DISTINCT FROM 'number' OR (p_payload->>'postMortemRevision')!~'^\d+$' OR
    jsonb_typeof(p_payload->'closePostMortem') IS DISTINCT FROM 'boolean' OR
    jsonb_typeof(p_payload->'postMortemActions') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'postMortemActions')>20
  THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF coalesce((before_row.business_postmortem->>'revision')::int,0)<>(p_payload->>'postMortemRevision')::int THEN RAISE EXCEPTION 'POSTMORTEM_STALE_REVISION';END IF;
  IF before_row.business_postmortem->>'state'='CLOSED' AND p_payload->'postMortem' IS DISTINCT FROM before_row.business_postmortem->'content' THEN RAISE EXCEPTION 'POSTMORTEM_IMMUTABLE';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_payload->'postMortem') item WHERE item.key NOT IN ('analysis','competitor','priceGap','solutionGap','clientFeedback','lessons','capitalization') OR jsonb_typeof(item.value)<>'string' OR length(item.value::text)>5002) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF (p_payload->>'closePostMortem')::boolean AND EXISTS(SELECT 1 FROM unnest(ARRAY['analysis','lessons','capitalization']) k WHERE btrim(coalesce(p_payload->'postMortem'->>k,''))='') THEN RAISE EXCEPTION 'POSTMORTEM_INCOMPLETE';END IF;
  -- The canonical action trigger still requires Quality WRITE/APPROVE as appropriate.
  DECLARE item jsonb; action_row public.project_actions%ROWTYPE; employee public.project_staffing_employee_overview%ROWTYPE; action_id uuid; action_code text;
  BEGIN
   FOR item IN SELECT value FROM jsonb_array_elements(p_payload->'postMortemActions') LOOP
    IF jsonb_typeof(item)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE k NOT IN ('id','title','ownerId','dueDate','priority','status','progress','proof')) OR
     jsonb_typeof(item->'title') IS DISTINCT FROM 'string' OR length(item->>'title')>500 OR btrim(coalesce(item->>'title',''))='' OR
     coalesce(item->>'priority','') NOT IN ('low','normal','high','critical') OR coalesce(item->>'status','') NOT IN ('open','in_progress','review','done','closed','cancelled') OR
     jsonb_typeof(item->'progress') IS DISTINCT FROM 'number' OR (item->>'progress')::numeric NOT BETWEEN 0 AND 100 OR
     coalesce(item->>'dueDate','')!~'^\d{4}-\d{2}-\d{2}$' OR coalesce(item->>'ownerId','')!~*'^[0-9a-f-]{36}$' OR length(coalesce(item->>'proof',''))>5000
    THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
    IF NOT public.p6one_authorize(p_tenant,'quality','WRITE') THEN RAISE EXCEPTION 'ROLE_DENIED';END IF;
    SELECT * INTO employee FROM public.project_staffing_employee_overview e WHERE e.organization_id=p_tenant AND e.employee_id=(item->>'ownerId')::uuid;
    IF employee.employee_id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED';END IF;
    IF item->>'id' IS NOT NULL THEN
     SELECT * INTO action_row FROM public.project_actions a WHERE a.id=(item->>'id')::uuid AND a.organization_id=p_tenant AND a.project_id IS NULL AND a.source_entity_type='avv' AND a.source_entity_id=p_target AND a.archived_at IS NULL FOR UPDATE;
     IF action_row.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED';END IF;
     UPDATE public.project_actions SET title=item->>'title',owner_employee_id=employee.employee_id,owner_name=employee.full_name,due_date=(item->>'dueDate')::date,priority=item->>'priority',status=item->>'status',progress_percent=(item->>'progress')::numeric,proof_reference=nullif(btrim(item->>'proof'),'') WHERE id=action_row.id;
    ELSE
     IF before_row.business_postmortem->>'state'='CLOSED' THEN RAISE EXCEPTION 'POSTMORTEM_IMMUTABLE';END IF;
     action_code:=public.next_project_code(p_tenant,extract(year FROM current_date)::int,'ACT');
     INSERT INTO public.project_actions(organization_id,project_id,code,title,action_type,action_category,origin_type,origin_id,origin_reference,source_entity_type,source_entity_id,source_reference,owner_employee_id,owner_name,due_date,priority,status,progress_percent,proof_reference)
     VALUES(p_tenant,NULL,action_code,item->>'title','corrective','corrective','avv',p_target,before_row.code,'avv',p_target,before_row.code,employee.employee_id,employee.full_name,(item->>'dueDate')::date,item->>'priority',item->>'status',(item->>'progress')::numeric,nullif(btrim(item->>'proof'),''));
    END IF;
   END LOOP;
  END;
  IF (p_payload->>'closePostMortem')::boolean AND EXISTS(SELECT 1 FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.source_entity_type='avv' AND a.source_entity_id=p_target AND a.archived_at IS NULL AND a.priority='critical' AND (a.status<>'closed' OR NOT a.closure_validated OR nullif(btrim(a.proof_reference),'') IS NULL)) THEN RAISE EXCEPTION 'POSTMORTEM_CRITICAL_ACTION_OPEN';END IF;
  UPDATE public.commercial_opportunities o SET business_postmortem=jsonb_build_object('revision',coalesce((o.business_postmortem->>'revision')::int,0)+1,'state',CASE WHEN o.business_postmortem->>'state'='CLOSED' OR (p_payload->>'closePostMortem')::boolean THEN 'CLOSED' ELSE 'DRAFT' END,'content',p_payload->'postMortem','actionIds',coalesce((SELECT jsonb_agg(a.id ORDER BY a.id) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.source_entity_type='avv' AND a.source_entity_id=p_target AND a.archived_at IS NULL),'[]'::jsonb),'actorId',auth.uid(),'recordedAt',clock_timestamp()),updated_at=clock_timestamp() WHERE o.id=p_target AND o.organization_id=p_tenant RETURNING * INTO after_row;
  result:=jsonb_build_object('id',p_target,'postMortem',after_row.business_postmortem);
  INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,'UPDATE_OPPORTUNITY',body,result);
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata) VALUES(auth.uid(),p_tenant,'OPPORTUNITY_POSTMORTEM','opportunity',p_target,'success',jsonb_build_object('reason',btrim(p_reason),'request_id',p_request,'before',before_row.business_postmortem,'after',after_row.business_postmortem));
  RETURN result;
 END IF;
 $branch$;
 definition:=replace(definition,anchor,branch||anchor);EXECUTE definition;
 definition:=pg_get_functiondef('p6one_delivery.opportunity_outcome_guard()'::regprocedure);
 anchor:=' RETURN NEW;';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_TRIGGER_ANCHOR_CHANGED';END IF;
 definition:=replace(definition,anchor,$guard$
 IF NEW.business_postmortem IS DISTINCT FROM OLD.business_postmortem THEN
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';END IF;
  PERFORM p6one_delivery.target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE');
 END IF;
 RETURN NEW;$guard$);EXECUTE definition;
 definition:=pg_get_functiondef('public.p6_business_read(uuid,text,integer)'::regprocedure);
 anchor:='''outcomeDetails'',o.outcome_details,';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_READ_ANCHOR_CHANGED';END IF;
 definition:=replace(definition,anchor,anchor||$read$'postMortem',o.business_postmortem,'canPostMortem',o.commercial_outcome IN ('lost','abandoned') AND public.p6one_authorize(p_tenant,'commerce','WRITE') AND public.p6one_authorize(p_tenant,'commerce','APPROVE'),'canWritePostMortemActions',public.p6one_authorize(p_tenant,'quality','WRITE'),'postMortemActions',CASE WHEN public.p6one_authorize(p_tenant,'quality','READ') THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status,'priority',a.priority,'owner_employee_id',a.owner_employee_id,'owner_name',a.owner_name,'due_date',a.due_date,'progress_percent',a.progress_percent,'proof_reference',a.proof_reference)) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id IS NULL AND a.source_entity_type='avv' AND a.source_entity_id=o.id AND a.archived_at IS NULL),'[]'::jsonb) ELSE NULL END,$read$);EXECUTE definition;
 definition:=pg_get_functiondef('p6one_delivery.action_project_source_guard()'::regprocedure);
 anchor:=' IF source_type NOT IN';
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'POSTMORTEM_ACTION_ANCHOR_CHANGED';END IF;
 definition:=replace(definition,anchor,$source$
 IF source_type='avv' THEN
  IF source_id IS NULL OR NEW.project_id IS NOT NULL OR NOT EXISTS(SELECT 1 FROM public.commercial_opportunities o WHERE o.id=source_id AND o.organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'QUALITY_ACTION_SOURCE_SCOPE_DENIED' USING ERRCODE='42501';END IF;
  IF NEW.status IN ('done','completed','closed') AND nullif(btrim(NEW.proof_reference),'') IS NULL THEN RAISE EXCEPTION 'QUALITY_ACTION_PROOF_REQUIRED';END IF;
  RETURN NEW;
 END IF;
 IF source_type NOT IN$source$);EXECUTE definition;
END $migration$;
COMMIT;
