-- Local forward package, not an amendment to the closed LOT6B candidate.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('p6one_delivery.opportunity_page_history(uuid,uuid[])') IS NULL THEN RAISE EXCEPTION 'OPPORTUNITY_FORWARD_CONTRACT_REQUIRED';END IF;
END $$;
CREATE TABLE p6one_delivery.ptf_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 quote_id uuid NOT NULL REFERENCES public.commercial_documents(id),version integer NOT NULL CHECK(version>0),
 source_version_id uuid REFERENCES p6one_delivery.ptf_versions(id),costing_version_id uuid REFERENCES p6one_delivery.costing_versions(id),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object'),identity_snapshot jsonb NOT NULL,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','SUBMITTED','VALIDATED','APPROVED')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_by uuid NOT NULL REFERENCES auth.users(id),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 submitted_by uuid REFERENCES auth.users(id),submitted_at timestamptz,validated_by uuid REFERENCES auth.users(id),validated_at timestamptz,
 approved_by uuid REFERENCES auth.users(id),approved_at timestamptz,reason text NOT NULL,
 CHECK((status='DRAFT' AND submitted_at IS NULL) OR (status<>'DRAFT' AND submitted_at IS NOT NULL AND submitted_by IS NOT NULL)),
 CHECK((status IN ('DRAFT','SUBMITTED') AND validated_at IS NULL) OR (status IN ('VALIDATED','APPROVED') AND validated_at IS NOT NULL AND validated_by IS NOT NULL)),
 CHECK((status<>'APPROVED' AND approved_at IS NULL) OR (status='APPROVED' AND approved_at IS NOT NULL AND approved_by IS NOT NULL)),
 UNIQUE(organization_id,quote_id,version)
);
ALTER TABLE p6one_delivery.ptf_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_delivery.ptf_versions FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.ptf_content_valid(p_content jsonb,p_complete boolean DEFAULT false)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT jsonb_typeof(p_content)='object' AND length(p_content::text)<=80000
 AND NOT EXISTS(SELECT 1 FROM jsonb_each(p_content)e WHERE jsonb_typeof(e.value)<>'string' OR length(e.value#>>'{}')>5000 OR e.key<>ALL(ARRAY[
 'object','context','customer_need','objectives','scope','applicable_documents','customer_documents','reference_documents','standards','document_assumptions',
 'understanding','solution','detailed_scope','work_packages','activities','inputs','work','deliverables','volume','technical_assumptions','technical_exclusions',
 'project_organization','roles','p6one_contacts','customer_contacts','responsibilities','governance','communication','profiles','skills','load','means','subcontracting',
 'start','duration','phases','milestones','deliveries','dependencies','controls','validation','acceptance_criteria','quality_arrangements','reviews','traceability',
 'steering','reporting','management_planning','actions','management_risks','meetings','escalation','changes','price_type','financial_items','quantities','discounts','payment_schedule','payment_terms',
 'limits','exclusions','warranties','customer_risks','confidentiality','intellectual_property','clauses']))
 AND (NOT p_complete OR NOT EXISTS(SELECT 1 FROM unnest(ARRAY['object','customer_need','scope','solution','deliverables','acceptance_criteria','payment_terms'])k WHERE btrim(coalesce(p_content->>k,''))=''));
$$;
REVOKE ALL ON FUNCTION p6one_delivery.ptf_content_valid(jsonb,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.ptf_identity(p_tenant uuid,p_quote uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE q public.commercial_documents%ROWTYPE;o public.commercial_opportunities%ROWTYPE;cv p6one_delivery.costing_versions%ROWTYPE;client_label text;
BEGIN
 SELECT * INTO q FROM public.commercial_documents WHERE organization_id=p_tenant AND id=p_quote AND document_type='quote';
 IF q.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 SELECT * INTO o FROM public.commercial_opportunities WHERE organization_id=p_tenant AND id=q.opportunity_id;
 SELECT legal_name INTO client_label FROM public.external_organizations WHERE organization_id=p_tenant AND id=q.third_party_id;
 SELECT * INTO cv FROM p6one_delivery.costing_versions WHERE organization_id=p_tenant AND quote_id=q.id ORDER BY version DESC LIMIT 1;
 RETURN jsonb_build_object('quoteId',q.id,'quoteVersionId',(SELECT id FROM p6one_delivery.quote_versions WHERE organization_id=p_tenant AND quote_id=q.id ORDER BY version DESC LIMIT 1),'reference',q.reference,'clientId',q.third_party_id,'client',client_label,
 'opportunityId',o.id,'opportunity',o.title,'amount',q.amount,'currency',coalesce(cv.currency,o.currency,'EUR'),'validity',q.valid_until,
 'costingVersionId',cv.id,'costingVersion',cv.version,'costingStatus',cv.status,'scope',cv.scope,'planning',cv.planning,
 'commercialTerms',coalesce(cv.commercial_terms,'{}'::jsonb),
 -- Explicit client-safe projection. Never copy unitCost, margin, comments or internal risks.
 'saleLines',coalesce((SELECT jsonb_agg(jsonb_build_object('lot',l->>'lot','designation',l->>'designation','unit',l->>'unit','quantity',l->>'quantity','unitSalePrice',l->>'unitSalePrice')) FROM jsonb_array_elements(coalesce(cv.lines,'[]'))l),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.ptf_identity(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.ptf_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE item p6one_delivery.ptf_versions%ROWTYPE;prior p6one_delivery.commands%ROWTYPE;q public.commercial_documents%ROWTYPE;
 parent_quote uuid;permission text;body jsonb;result jsonb;identity_data jsonb;content_data jsonb;before_data jsonb;new_id uuid;
BEGIN
 IF auth.uid() IS NULL OR p_request IS NULL OR p_target IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR btrim(coalesce(p_reason,''))='' OR length(p_payload::text)>90000 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation NOT IN ('CREATE_PTF','CREATE_PTF_VERSION','SAVE_PTF','SUBMIT_PTF','VALIDATE_PTF','APPROVE_PTF') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_operation='CREATE_PTF' THEN parent_quote:=p_target;
 ELSE SELECT * INTO item FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND id=p_target;parent_quote:=item.quote_id;END IF;
 permission:=CASE WHEN p_operation IN ('VALIDATE_PTF','APPROVE_PTF') THEN 'APPROVE' ELSE 'WRITE' END;
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',parent_quote,permission);
 PERFORM p6one_delivery.lock_target(p_tenant,'quote',parent_quote);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>p_operation OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 IF p_operation<>'CREATE_PTF' THEN SELECT * INTO item FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND id=p_target FOR UPDATE;END IF;
 SELECT * INTO q FROM public.commercial_documents WHERE organization_id=p_tenant AND id=parent_quote;
 identity_data:=p6one_delivery.ptf_identity(p_tenant,parent_quote);
 IF p_operation IN ('CREATE_PTF','CREATE_PTF_VERSION') THEN
  IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF q.status IN ('ARCHIVED','REVOKED','SUSPENDED') THEN RAISE EXCEPTION 'QUOTE_NOT_ELIGIBLE';END IF;
  IF p_operation='CREATE_PTF' AND EXISTS(SELECT 1 FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=parent_quote) THEN RAISE EXCEPTION 'PTF_EXISTS_USE_REVISION';END IF;
  IF p_operation='CREATE_PTF_VERSION' THEN content_data:=item.content;
  ELSE
   SELECT jsonb_strip_nulls(jsonb_build_object('object',q.title,'customer_need',o.description,'scope',identity_data->>'scope','management_planning',identity_data->>'planning'))
   INTO content_data FROM (SELECT 1)s LEFT JOIN public.commercial_opportunities o ON o.id=q.opportunity_id AND o.organization_id=p_tenant;
  END IF;
  IF NOT coalesce(p6one_delivery.ptf_content_valid(content_data),false) THEN RAISE EXCEPTION 'INVALID_PTF_CONTENT';END IF;
  INSERT INTO p6one_delivery.ptf_versions(organization_id,quote_id,version,source_version_id,costing_version_id,content,identity_snapshot,created_by,updated_by,reason)
  SELECT p_tenant,q.id,coalesce(max(v.version),0)+1,item.id,(identity_data->>'costingVersionId')::uuid,content_data,identity_data,auth.uid(),auth.uid(),btrim(p_reason)
  FROM p6one_delivery.ptf_versions v WHERE v.organization_id=p_tenant AND v.quote_id=q.id RETURNING id INTO new_id;
 ELSE
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload)k WHERE k NOT IN ('content','revision')) OR NOT(p_payload?'revision')
  OR jsonb_typeof(p_payload->'revision')<>'number' OR (p_payload->>'revision')::integer<>item.revision THEN RAISE EXCEPTION 'PTF_STALE_REVISION';END IF;
  before_data:=to_jsonb(item);
  IF p_operation='SAVE_PTF' THEN
   IF item.status<>'DRAFT' THEN RAISE EXCEPTION 'PTF_IMMUTABLE_CREATE_VERSION';END IF;
   IF NOT coalesce(p6one_delivery.ptf_content_valid(p_payload->'content'),false) THEN RAISE EXCEPTION 'INVALID_PTF_CONTENT';END IF;
   UPDATE p6one_delivery.ptf_versions SET content=p_payload->'content' WHERE id=item.id;
  ELSE
   IF p_payload?'content' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
   IF NOT p6one_delivery.ptf_content_valid(item.content,true) THEN RAISE EXCEPTION 'PTF_INCOMPLETE';END IF;
   IF p_operation='SUBMIT_PTF' THEN
    IF item.status<>'DRAFT' THEN RAISE EXCEPTION 'PTF_INVALID_TRANSITION';END IF;
    -- Submission captures actual quote and client-safe economic data, never stale local UI fields.
    UPDATE p6one_delivery.ptf_versions SET status='SUBMITTED',identity_snapshot=identity_data,costing_version_id=(identity_data->>'costingVersionId')::uuid,submitted_by=auth.uid(),submitted_at=statement_timestamp() WHERE id=item.id;
   ELSE
    IF item.identity_snapshot<>identity_data OR identity_data->>'costingStatus' IS DISTINCT FROM 'PUBLISHED' THEN RAISE EXCEPTION 'PTF_STALE_SOURCE';END IF;
    IF p_operation='VALIDATE_PTF' THEN
     IF item.status<>'SUBMITTED' THEN RAISE EXCEPTION 'PTF_INVALID_TRANSITION';END IF;
     UPDATE p6one_delivery.ptf_versions SET status='VALIDATED',validated_by=auth.uid(),validated_at=statement_timestamp() WHERE id=item.id;
    ELSE
     IF item.status<>'VALIDATED' THEN RAISE EXCEPTION 'PTF_INVALID_TRANSITION';END IF;
     UPDATE p6one_delivery.ptf_versions SET status='APPROVED',approved_by=auth.uid(),approved_at=statement_timestamp() WHERE id=item.id;
    END IF;
   END IF;
  END IF;
  UPDATE p6one_delivery.ptf_versions SET revision=revision+1,updated_by=auth.uid(),updated_at=statement_timestamp(),reason=btrim(p_reason) WHERE id=item.id;
  new_id:=item.id;
 END IF;
 result:=jsonb_build_object('id',new_id);
 INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,p_operation,body,result);
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 SELECT auth.uid(),p_tenant,p_operation,'ptf',new_id,'success',jsonb_build_object('source','BUSINESS_COMPLETION','reason',btrim(p_reason),'request_id',p_request,'before',before_data,'after',to_jsonb(v)) FROM p6one_delivery.ptf_versions v WHERE id=new_id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.ptf_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.p6_ptf_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.ptf_command($1,$2,$3,$4,$5,$6); $$;
REVOKE ALL ON FUNCTION public.p6_ptf_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6_ptf_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;

CREATE FUNCTION public.p6_ptf_detail(p_tenant uuid,p_quote uuid,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE versions jsonb;can_write boolean:=false;can_approve boolean:=false;current_identity jsonb;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'READ');
 IF p_offset IS NULL OR p_offset<0 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'quote',p_quote,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 current_identity:=p6one_delivery.ptf_identity(p_tenant,p_quote);
 SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) INTO versions FROM (
 SELECT id,version,source_version_id,costing_version_id,content,identity_snapshot,status,revision,created_by,created_at,updated_by,updated_at,
 submitted_by,submitted_at,validated_by,validated_at,approved_by,approved_at,reason,
 identity_snapshot<>current_identity source_stale
 FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote
 AND (can_write OR can_approve OR status='APPROVED') ORDER BY version DESC LIMIT 10 OFFSET p_offset)v;
 RETURN jsonb_build_object('ptfV1',true,'versions',versions,'canWrite',can_write,'canApprove',can_approve,'currentIdentity',current_identity,
 'total',(SELECT count(*) FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=p_quote AND (can_write OR can_approve OR status='APPROVED')));
END $$;
REVOKE ALL ON FUNCTION public.p6_ptf_detail(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p6_ptf_detail(uuid,uuid,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.p6_business_read(p_tenant uuid,p_module text,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE model jsonb;ids uuid[];
BEGIN
 model:=p6one_delivery.read_model(p_tenant,p_module,p_offset);
 IF p_module='commerce' THEN
  SELECT coalesce(array_agg((r->>'id')::uuid),ARRAY[]::uuid[]) INTO ids FROM jsonb_array_elements(model->'rows')r;
  model:=model||jsonb_build_object('opportunityUpdateV2',true,'opportunityHistory',p6one_delivery.opportunity_page_history(p_tenant,ids),'ptfV1',true);
 END IF;
 RETURN model;
END $$;
REVOKE ALL ON FUNCTION public.p6_business_read(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_business_read(uuid,text,integer) TO authenticated;
COMMIT;
