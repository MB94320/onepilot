-- Local forward delta only. Closed LOT6B candidate and production are untouched.
BEGIN;
ALTER TABLE p6one_delivery.counters DROP CONSTRAINT counters_entity_type_check;
ALTER TABLE p6one_delivery.counters ADD CONSTRAINT counters_entity_type_check CHECK(entity_type IN ('opportunity','project','quote','order','contract','document','deliverable','risk','audit','ncr','capa','req'));
CREATE TABLE p6one_delivery.business_requirements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 opportunity_id uuid NOT NULL REFERENCES public.commercial_opportunities(id),
 project_id uuid REFERENCES public.project_projects(id),
 code text NOT NULL,title text NOT NULL,description text NOT NULL DEFAULT '',
 acceptance_criteria text NOT NULL,source_reference text NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by uuid NOT NULL REFERENCES auth.users(id),updated_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE(organization_id,opportunity_id,code)
);
ALTER TABLE p6one_delivery.business_requirements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_delivery.business_requirements FROM PUBLIC,anon,authenticated;

-- Reuse the existing Risk and Skill Need masters. Before handover, the canonical
-- parent is an opportunity; after handover the SAME IDs acquire a project link.
ALTER TABLE public.project_risks ADD COLUMN source_opportunity_id uuid REFERENCES public.commercial_opportunities(id);
ALTER TABLE public.project_risks ADD COLUMN avv_revision integer NOT NULL DEFAULT 1 CHECK(avv_revision>0);
ALTER TABLE public.project_risks ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE public.project_risks ADD CONSTRAINT project_risks_parent_required CHECK(project_id IS NOT NULL OR source_opportunity_id IS NOT NULL);
CREATE UNIQUE INDEX project_risks_avv_code ON public.project_risks(organization_id,source_opportunity_id,code) WHERE source_opportunity_id IS NOT NULL;
ALTER TABLE public.project_skill_requirements ADD COLUMN source_opportunity_id uuid REFERENCES public.commercial_opportunities(id);
ALTER TABLE public.project_skill_requirements ADD COLUMN avv_revision integer NOT NULL DEFAULT 1 CHECK(avv_revision>0);
ALTER TABLE public.project_skill_requirements ALTER COLUMN project_id DROP NOT NULL;
ALTER TABLE public.project_skill_requirements ADD CONSTRAINT project_skill_requirements_parent_required CHECK(project_id IS NOT NULL OR source_opportunity_id IS NOT NULL);

-- Existing project RLS is not broadened. Pre-project records cannot be read or
-- changed through the old direct-table API: only guarded opportunity RPCs.
CREATE POLICY project_risks_avv_direct_deny ON public.project_risks AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(project_id IS NOT NULL) WITH CHECK(project_id IS NOT NULL);
CREATE POLICY project_skill_requirements_avv_direct_deny ON public.project_skill_requirements AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(project_id IS NOT NULL) WITH CHECK(project_id IS NOT NULL);

CREATE FUNCTION p6one_delivery.avv_parent_integrity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE parent_tenant uuid;
BEGIN
 IF TG_OP='UPDATE' AND OLD.source_opportunity_id IS DISTINCT FROM NEW.source_opportunity_id THEN RAISE EXCEPTION 'IMMUTABLE_AVV_ORIGIN';END IF;
 IF NEW.source_opportunity_id IS NOT NULL THEN
  SELECT organization_id INTO parent_tenant FROM public.commercial_opportunities WHERE id=NEW.source_opportunity_id;
  IF parent_tenant IS DISTINCT FROM NEW.organization_id THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 END IF;
 IF NEW.project_id IS NOT NULL THEN
  SELECT organization_id INTO parent_tenant FROM public.project_projects WHERE id=NEW.project_id;
  IF parent_tenant IS DISTINCT FROM NEW.organization_id THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 END IF;
 IF TG_OP='UPDATE' AND NEW.source_opportunity_id IS NOT NULL THEN NEW.avv_revision:=OLD.avv_revision+1;END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.avv_parent_integrity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER project_risks_avv_parent BEFORE INSERT OR UPDATE ON public.project_risks FOR EACH ROW EXECUTE FUNCTION p6one_delivery.avv_parent_integrity();
CREATE TRIGGER project_skill_requirements_avv_parent BEFORE INSERT OR UPDATE ON public.project_skill_requirements FOR EACH ROW EXECUTE FUNCTION p6one_delivery.avv_parent_integrity();

CREATE FUNCTION p6one_delivery.avv_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior p6one_delivery.commands%ROWTYPE;body jsonb;item_id uuid;old_data jsonb;new_data jsonb;result jsonb;
 skill public.hr_skill_catalog%ROWTYPE;next_code text;expected_revision integer;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');
 IF auth.uid() IS NULL OR p_request IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR length(p_payload::text)>20000 OR btrim(coalesce(p_reason,''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation NOT IN ('SAVE_AVV_REQUIREMENT','SAVE_AVV_RISK','SAVE_AVV_SKILL_NEED') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'opportunity',p_target);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>p_operation OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id
 WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=p_target AND r.decision IS NOT NULL AND t.kind IN ('AVV','HANDOVER'))
 THEN RAISE EXCEPTION 'REVIEWED_AVV_IMMUTABLE';END IF;
 item_id:=nullif(p_payload->>'id','')::uuid;expected_revision:=nullif(p_payload->>'revision','')::integer;
 IF p_operation='SAVE_AVV_REQUIREMENT' THEN
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE k NOT IN ('id','revision','title','description','acceptanceCriteria','sourceReference'))
  OR btrim(coalesce(p_payload->>'title',''))='' OR btrim(coalesce(p_payload->>'acceptanceCriteria',''))='' OR btrim(coalesce(p_payload->>'sourceReference',''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF item_id IS NOT NULL THEN
   SELECT to_jsonb(r) INTO old_data FROM p6one_delivery.business_requirements r WHERE organization_id=p_tenant AND opportunity_id=p_target AND id=item_id FOR UPDATE;
   IF old_data IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
   IF expected_revision IS DISTINCT FROM (old_data->>'revision')::integer THEN RAISE EXCEPTION 'AVV_STALE_REVISION';END IF;
   UPDATE p6one_delivery.business_requirements SET title=btrim(p_payload->>'title'),description=coalesce(p_payload->>'description',''),acceptance_criteria=btrim(p_payload->>'acceptanceCriteria'),source_reference=btrim(p_payload->>'sourceReference'),revision=revision+1,updated_by=auth.uid(),updated_at=statement_timestamp() WHERE id=item_id RETURNING to_jsonb(business_requirements.*) INTO new_data;
  ELSE
   next_code:=p6one_delivery.next_number(p_tenant,'req');
   INSERT INTO p6one_delivery.business_requirements(organization_id,opportunity_id,code,title,description,acceptance_criteria,source_reference,created_by,updated_by)
   VALUES(p_tenant,p_target,next_code,btrim(p_payload->>'title'),coalesce(p_payload->>'description',''),btrim(p_payload->>'acceptanceCriteria'),btrim(p_payload->>'sourceReference'),auth.uid(),auth.uid()) RETURNING id,to_jsonb(business_requirements.*) INTO item_id,new_data;
  END IF;
 ELSIF p_operation='SAVE_AVV_RISK' THEN
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE k NOT IN ('id','revision','title','description','probability','impact','mitigationPlan','reviewDate'))
  OR btrim(coalesce(p_payload->>'title',''))='' OR (p_payload->>'probability')::integer NOT BETWEEN 1 AND 4 OR (p_payload->>'impact')::integer NOT BETWEEN 1 AND 4
  OR p_payload->>'probability' IS NULL OR p_payload->>'impact' IS NULL OR btrim(coalesce(p_payload->>'mitigationPlan',''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF item_id IS NOT NULL THEN
   SELECT to_jsonb(r) INTO old_data FROM public.project_risks r WHERE organization_id=p_tenant AND source_opportunity_id=p_target AND id=item_id AND project_id IS NULL FOR UPDATE;
   IF old_data IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
   IF expected_revision IS DISTINCT FROM (old_data->>'avv_revision')::integer THEN RAISE EXCEPTION 'AVV_STALE_REVISION';END IF;
   UPDATE public.project_risks SET title=btrim(p_payload->>'title'),description=coalesce(p_payload->>'description',''),probability=(p_payload->>'probability')::integer,impact=(p_payload->>'impact')::integer,mitigation_plan=btrim(p_payload->>'mitigationPlan'),review_date=nullif(p_payload->>'reviewDate','')::date,updated_at=statement_timestamp() WHERE id=item_id RETURNING to_jsonb(project_risks.*) INTO new_data;
  ELSE
   next_code:=p6one_delivery.next_number(p_tenant,'risk');
   INSERT INTO public.project_risks(organization_id,source_opportunity_id,code,title,description,probability,impact,mitigation_plan,review_date)
   VALUES(p_tenant,p_target,next_code,btrim(p_payload->>'title'),coalesce(p_payload->>'description',''),(p_payload->>'probability')::integer,(p_payload->>'impact')::integer,btrim(p_payload->>'mitigationPlan'),nullif(p_payload->>'reviewDate','')::date) RETURNING id,to_jsonb(project_risks.*) INTO item_id,new_data;
  END IF;
 ELSE
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE k NOT IN ('id','revision','skillId','requiredLevel','minimumPeople','plannedHours','justification'))
  OR (p_payload->>'requiredLevel')::integer NOT BETWEEN 0 AND 4 OR (p_payload->>'minimumPeople')::integer NOT BETWEEN 1 AND 1000
  OR (p_payload->>'plannedHours')::numeric<=0 OR p_payload->>'requiredLevel' IS NULL OR p_payload->>'minimumPeople' IS NULL OR p_payload->>'plannedHours' IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  SELECT * INTO skill FROM public.hr_skill_catalog WHERE organization_id=p_tenant AND id=(p_payload->>'skillId')::uuid AND is_active AND archived_at IS NULL;
  IF skill.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
  IF item_id IS NOT NULL THEN
   SELECT to_jsonb(r) INTO old_data FROM public.project_skill_requirements r WHERE organization_id=p_tenant AND source_opportunity_id=p_target AND id=item_id AND project_id IS NULL FOR UPDATE;
   IF old_data IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
   IF expected_revision IS DISTINCT FROM (old_data->>'avv_revision')::integer THEN RAISE EXCEPTION 'AVV_STALE_REVISION';END IF;
   UPDATE public.project_skill_requirements SET skill_id=skill.id,skill_code=skill.code,skill_name=skill.name,skill_family=skill.family,required_level=(p_payload->>'requiredLevel')::integer,minimum_people=(p_payload->>'minimumPeople')::integer,planned_hours=(p_payload->>'plannedHours')::numeric,justification=coalesce(p_payload->>'justification',''),updated_at=statement_timestamp() WHERE id=item_id RETURNING to_jsonb(project_skill_requirements.*) INTO new_data;
  ELSE
   INSERT INTO public.project_skill_requirements(organization_id,source_opportunity_id,skill_id,skill_code,skill_name,skill_family,required_level,minimum_people,planned_hours,justification)
   VALUES(p_tenant,p_target,skill.id,skill.code,skill.name,skill.family,(p_payload->>'requiredLevel')::integer,(p_payload->>'minimumPeople')::integer,(p_payload->>'plannedHours')::numeric,coalesce(p_payload->>'justification','')) RETURNING id,to_jsonb(project_skill_requirements.*) INTO item_id,new_data;
  END IF;
 END IF;
 result:=jsonb_build_object('id',item_id,'revision',coalesce(new_data->'revision',new_data->'avv_revision'));
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,p_operation,body,result);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,p_operation,'opportunity',p_target,'success',jsonb_build_object('object_id',item_id,'reason',btrim(p_reason),'before',old_data,'after',new_data,'request_id',p_request,'source','AVV_CANONICAL_CONTINUITY'));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.avv_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.avv_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;

CREATE FUNCTION p6one_delivery.avv_detail(p_tenant uuid,p_opportunity uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE model jsonb;can_write boolean:=false;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_opportunity,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_opportunity,'WRITE');can_write:=true;
 EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE='42501' OR SQLERRM IN ('ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED') THEN can_write:=false;ELSE RAISE;END IF;
 END;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=p_opportunity AND r.decision IS NOT NULL AND t.kind IN ('AVV','HANDOVER')) THEN can_write:=false;END IF;
 SELECT jsonb_build_object('opportunity',jsonb_build_object('id',o.id,'reference',o.code,'title',o.title),'canWrite',can_write,
 'requirements',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.code) FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.opportunity_id=p_opportunity),'[]'),
 'risks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'revision',r.avv_revision,'code',r.code,'title',r.title,'description',r.description,'probability',r.probability,'impact',r.impact,'mitigation_plan',r.mitigation_plan,'review_date',r.review_date,'project_id',r.project_id) ORDER BY r.code) FROM public.project_risks r WHERE r.organization_id=p_tenant AND r.source_opportunity_id=p_opportunity),'[]'),
 'needs',coalesce((SELECT jsonb_agg(jsonb_build_object('id',n.id,'revision',n.avv_revision,'skill_id',n.skill_id,'skill_name',n.skill_name,'required_level',n.required_level,'minimum_people',n.minimum_people,'planned_hours',n.planned_hours,'justification',n.justification,'project_id',n.project_id) ORDER BY n.created_at) FROM public.project_skill_requirements n WHERE n.organization_id=p_tenant AND n.source_opportunity_id=p_opportunity),'[]'),
 'skills',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'label',s.name) ORDER BY s.name) FROM public.hr_skill_catalog s WHERE s.organization_id=p_tenant AND s.is_active AND s.archived_at IS NULL),'[]')) INTO model
 FROM public.commercial_opportunities o WHERE o.organization_id=p_tenant AND o.id=p_opportunity;
 RETURN model;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.avv_detail(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.avv_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_avv_detail(p_tenant uuid,p_opportunity uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.avv_detail(p_tenant,p_opportunity) $$;
REVOKE ALL ON FUNCTION public.p6_avv_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_avv_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_avv_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.avv_command(p_tenant,p_operation,p_request,p_target,p_payload,p_reason) $$;
REVOKE ALL ON FUNCTION public.p6_avv_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_avv_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
-- Conversion delegates to the unchanged authoritative workflow and only attaches
-- canonical children inside the SAME transaction; no duplicate risk or need.
CREATE FUNCTION p6one_delivery.attach_avv_objects(p_tenant uuid,p_opportunity uuid,p_project uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE requirements_count integer;risks_count integer;needs_count integer;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_opportunity,'WRITE');
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');
 IF NOT EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id=p_tenant AND id=p_project AND opportunity_id=p_opportunity AND source_type='opportunity') THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 UPDATE p6one_delivery.business_requirements SET project_id=p_project WHERE organization_id=p_tenant AND opportunity_id=p_opportunity AND project_id IS NULL;
 GET DIAGNOSTICS requirements_count=ROW_COUNT;
 UPDATE public.project_risks SET project_id=p_project WHERE organization_id=p_tenant AND source_opportunity_id=p_opportunity AND project_id IS NULL;
 GET DIAGNOSTICS risks_count=ROW_COUNT;
 UPDATE public.project_skill_requirements SET project_id=p_project WHERE organization_id=p_tenant AND source_opportunity_id=p_opportunity AND project_id IS NULL;
 GET DIAGNOSTICS needs_count=ROW_COUNT;
 IF requirements_count+risks_count+needs_count>0 THEN
  INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
  VALUES(auth.uid(),p_tenant,'HANDOVER_AVV_OBJECTS','project',p_project,'success',jsonb_build_object('opportunity_id',p_opportunity,'requirements',requirements_count,'risks',risks_count,'skill_needs',needs_count,'preserved_ids',true));
 END IF;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.attach_avv_objects(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.attach_avv_objects(uuid,uuid,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.p6_business_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE result jsonb;
BEGIN
 IF p_operation='UPDATE_OPPORTUNITY' THEN RETURN p6one_delivery.opportunity_update(p_tenant,p_request,p_target,p_payload,p_reason);END IF;
 result:=p6one_delivery.command(p_tenant,p_operation,p_request,p_target,p_payload,p_reason);
 IF p_operation='CONVERT_OPPORTUNITY' THEN PERFORM p6one_delivery.attach_avv_objects(p_tenant,p_target,(result->>'id')::uuid);END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.p6_business_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_business_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.p6_business_read(p_tenant uuid,p_module text,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE model jsonb;ids uuid[];
BEGIN
 model:=p6one_delivery.read_model(p_tenant,p_module,p_offset);
 IF p_module='commerce' THEN
  SELECT coalesce(array_agg((r->>'id')::uuid),ARRAY[]::uuid[]) INTO ids FROM jsonb_array_elements(model->'rows')r;
  model:=model||jsonb_build_object('opportunityUpdateV2',true,'opportunityHistory',p6one_delivery.opportunity_page_history(p_tenant,ids),'ptfV1',true,'avvV1',true);
 END IF;
 RETURN model;
END $$;
REVOKE ALL ON FUNCTION public.p6_business_read(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_business_read(uuid,text,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
