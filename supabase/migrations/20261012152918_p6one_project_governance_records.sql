-- Local forward package authorized by Founder; closed LOT6B candidate unchanged.
BEGIN;
CREATE TABLE p6one_delivery.project_governance_versions (
 id uuid PRIMARY KEY REFERENCES public.document_versions(id),
 document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 project_id uuid NOT NULL REFERENCES public.project_projects(id),
 kind text NOT NULL CHECK(kind IN ('KOM','RDL','RETEX')),
 version integer NOT NULL CHECK(version>0),
 source_version_id uuid REFERENCES p6one_delivery.project_governance_versions(id),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object'),snapshot jsonb NOT NULL,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','VALIDATED')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_by uuid NOT NULL REFERENCES auth.users(id),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 validated_by uuid REFERENCES auth.users(id),validated_at timestamptz,
 reason text NOT NULL CHECK(btrim(reason)<>''),
 CHECK((status='DRAFT' AND validated_by IS NULL AND validated_at IS NULL)
 OR (status='VALIDATED' AND validated_by IS NOT NULL AND validated_at IS NOT NULL)),
 UNIQUE(organization_id,project_id,kind,version)
);
ALTER TABLE p6one_delivery.project_governance_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_delivery.project_governance_versions FROM PUBLIC,anon,authenticated;
COMMENT ON TABLE p6one_delivery.project_governance_versions IS
 'Private typed extension of canonical DOCUMENT/DOCUMENT_VERSION; no parallel document or resource master.';

CREATE FUNCTION p6one_delivery.governance_validate_content(p_tenant uuid,p_project uuid,p_content jsonb,p_complete boolean)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE k text;r jsonb;ref uuid;
BEGIN
 IF jsonb_typeof(p_content) IS DISTINCT FROM 'object' OR length(p_content::text)>75000 THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
 FOR k IN SELECT jsonb_object_keys(p_content) LOOP
  IF k IN ('title','date','objectives','scope','governance','planning','milestones','budget','resources','skills','capacity','risks','quality','deliverables','communication','decisions','lessons') THEN
   IF jsonb_typeof(p_content->k) IS DISTINCT FROM 'string' OR length(p_content->>k)>5000 THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  ELSIF k NOT IN ('participants','obs','raci','actionIds') THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
 END LOOP;
 IF nullif(p_content->>'date','') IS NOT NULL THEN
  IF p_content->>'date' !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  PERFORM (p_content->>'date')::date;
 END IF;
 FOR k IN SELECT unnest(ARRAY['participants','obs','raci','actionIds']) LOOP
  IF p_content?k AND jsonb_typeof(p_content->k) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  IF p_content?k AND jsonb_array_length(p_content->k)>200 THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
 END LOOP;
 IF p_complete AND (btrim(coalesce(p_content->>'title',''))='' OR btrim(coalesce(p_content->>'date',''))=''
 OR btrim(coalesce(p_content->>'objectives',''))='' OR btrim(coalesce(p_content->>'decisions',''))=''
 OR jsonb_array_length(coalesce(p_content->'participants','[]'))=0) THEN RAISE EXCEPTION 'GOVERNANCE_INCOMPLETE';END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(coalesce(p_content->'participants','[]')) LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  ref:=(r#>>'{}')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id=p_tenant AND id=ref AND is_active) THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
 END LOOP;
 FOR r IN SELECT value FROM jsonb_array_elements(coalesce(p_content->'actionIds','[]')) LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  ref:=(r#>>'{}')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.project_actions WHERE organization_id=p_tenant AND project_id=p_project AND id=ref AND archived_at IS NULL) THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
 END LOOP;
 FOR r IN SELECT value FROM jsonb_array_elements(coalesce(p_content->'obs','[]')) LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(r)x WHERE x NOT IN ('employeeId','role','parentEmployeeId'))
  OR jsonb_typeof(r->'role') IS DISTINCT FROM 'string' OR btrim(coalesce(r->>'role',''))='' OR length(r->>'role')>200 THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  ref:=(r->>'employeeId')::uuid;
  IF ref IS NULL OR NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id=p_tenant AND id=ref AND is_active) THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
  IF nullif(r->>'parentEmployeeId','') IS NOT NULL THEN
   IF r->>'parentEmployeeId'=r->>'employeeId' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_content->'obs')o WHERE o->>'employeeId'=r->>'parentEmployeeId') THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
  END IF;
 END LOOP;
 IF (SELECT count(*)<>count(DISTINCT value->>'employeeId') FROM jsonb_array_elements(coalesce(p_content->'obs','[]'))) THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
 IF EXISTS(WITH RECURSIVE edges AS (SELECT value->>'employeeId' id,nullif(value->>'parentEmployeeId','') parent FROM jsonb_array_elements(coalesce(p_content->'obs','[]'))),
 paths AS (SELECT id,parent,ARRAY[id] visited,false cycle FROM edges UNION ALL SELECT p.id,e.parent,p.visited||e.id,e.id=ANY(p.visited) FROM paths p JOIN edges e ON e.id=p.parent WHERE NOT p.cycle)
 SELECT 1 FROM paths WHERE cycle) THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(coalesce(p_content->'raci','[]')) LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(r)x WHERE x NOT IN ('taskId','responsibleId','accountableId','consultedIds','informedIds')) THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
  IF NOT EXISTS(SELECT 1 FROM public.project_tasks WHERE organization_id=p_tenant AND project_id=p_project AND id=(r->>'taskId')::uuid AND archived_at IS NULL) THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
  FOR k IN SELECT unnest(ARRAY['responsibleId','accountableId']) LOOP
   IF p_complete AND nullif(r->>k,'') IS NULL THEN RAISE EXCEPTION 'GOVERNANCE_INCOMPLETE';END IF;
   IF nullif(r->>k,'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id=p_tenant AND id=(r->>k)::uuid AND is_active) THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
  END LOOP;
  FOR k IN SELECT unnest(ARRAY['consultedIds','informedIds']) LOOP
   IF r?k AND jsonb_typeof(r->k) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
   IF r?k AND jsonb_array_length(r->k)>100 THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
   FOR ref IN SELECT (value#>>'{}')::uuid FROM jsonb_array_elements(coalesce(r->k,'[]')) LOOP
    IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE organization_id=p_tenant AND id=ref AND is_active) THEN RAISE EXCEPTION 'GOVERNANCE_LINK_DENIED';END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 IF (SELECT count(*)<>count(DISTINCT value->>'taskId') FROM jsonb_array_elements(coalesce(p_content->'raci','[]'))) THEN RAISE EXCEPTION 'INVALID_GOVERNANCE_CONTENT';END IF;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.governance_validate_content(uuid,uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.governance_snapshot(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('project',jsonb_build_object('id',p.id,'code',p.code,'name',p.name,'startDate',p.start_date,'endDate',p.end_date,'sourceId',p.source_id),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'code',t.code,'wbs',t.wbs_code,'name',t.name,'startDate',t.start_date,'dueDate',t.due_date,'plannedHours',t.planned_hours,'responsibleId',t.assignee_employee_id) ORDER BY t.wbs_code,t.id) FROM public.project_tasks t WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL),'[]'),
 'risks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'title',r.title,'status',r.status) ORDER BY r.id) FROM public.project_risks r WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.archived_at IS NULL),'[]'))
 FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project;
$$;
REVOKE ALL ON FUNCTION p6one_delivery.governance_snapshot(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.governance_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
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
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)x WHERE x NOT IN ('kind','content')) OR p_payload->>'kind' IS NULL OR p_payload->>'kind' NOT IN ('KOM','RDL','RETEX') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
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
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.governance_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION p6one_delivery.governance_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
CREATE FUNCTION public.p6_project_record_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.governance_command($1,$2,$3,$4,$5,$6);$$;
REVOKE ALL ON FUNCTION public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;

CREATE FUNCTION p6one_delivery.governance_detail(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE versions jsonb;can_write boolean:=false;can_approve boolean:=false;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.kind,v.version DESC),'[]') INTO versions FROM p6one_delivery.project_governance_versions v WHERE organization_id=p_tenant AND project_id=p_project;
 RETURN jsonb_build_object('projectRecordsV1',true,'canWrite',can_write,'canApprove',can_approve,'versions',versions,'currentSnapshot',p6one_delivery.governance_snapshot(p_tenant,p_project),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name) FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status) ORDER BY a.code) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'));
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.governance_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION p6one_delivery.governance_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_project_record_detail(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.governance_detail($1,$2);$$;
REVOKE ALL ON FUNCTION public.p6_project_record_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_record_detail(uuid,uuid) TO authenticated;
COMMIT;
