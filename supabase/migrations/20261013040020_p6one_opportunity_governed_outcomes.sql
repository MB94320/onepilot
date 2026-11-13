-- Forward delta: an immutable AVV dossier still needs a governed commercial outcome.
-- Only stage changes after review, with existing WRITE + APPROVE, never economic edits.
BEGIN;
-- Additive, no backfill: legacy won/lost stage values remain historical values.
ALTER TABLE public.commercial_opportunities ADD COLUMN commercial_outcome text CHECK(commercial_outcome IN ('won','lost','abandoned')),
 ADD COLUMN outcome_recorded_at timestamptz, ADD COLUMN outcome_details jsonb;
CREATE FUNCTION p6one_delivery.opportunity_outcome_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF (NEW.commercial_outcome,NEW.outcome_recorded_at,NEW.outcome_details) IS DISTINCT FROM (OLD.commercial_outcome,OLD.outcome_recorded_at,OLD.outcome_details) THEN
  IF OLD.commercial_outcome IS NOT NULL THEN RAISE EXCEPTION 'OPPORTUNITY_OUTCOME_IMMUTABLE';END IF;
  -- Direct public-table writers cannot bypass the governed command and its proof checks.
  IF NOT has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT') THEN RAISE EXCEPTION 'USE_GOVERNED_OPPORTUNITY_OUTCOME';END IF;
  PERFORM p6one_delivery.target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.opportunity_outcome_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER opportunity_outcome_guard BEFORE INSERT OR UPDATE ON public.commercial_opportunities FOR EACH ROW EXECUTE FUNCTION p6one_delivery.opportunity_outcome_guard();
CREATE OR REPLACE FUNCTION p6one_delivery.opportunity_update(p_tenant uuid,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior p6one_delivery.commands%ROWTYPE;before_row public.commercial_opportunities%ROWTYPE;
 after_row public.commercial_opportunities%ROWTYPE;result jsonb;body jsonb;new_stage text;reviewed boolean;new_outcome text;
 q public.commercial_documents%ROWTYPE;ptf p6one_delivery.ptf_versions%ROWTYPE;client_event p6one_delivery.ptf_client_events%ROWTYPE;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');
 IF p_request IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR length(p_payload::text)>100000 OR btrim(coalesce(p_reason,''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('title','description','probability','amount','estimatedCost','closeDate','currency','stage','status','outcome','outcomeDetails')) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'opportunity',p_target);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prior.operation<>'UPDATE_OPPORTUNITY' OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;RETURN prior.result;END IF;
 SELECT * INTO before_row FROM public.commercial_opportunities WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF before_row.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 reviewed:=EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=p_target AND r.decision IS NOT NULL AND t.kind IN ('AVV','HANDOVER'));
 IF p_payload?'currency' AND coalesce(p_payload->>'currency','')!~'^[A-Z]{3}$' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload?'currency' AND p_payload->>'currency' IS DISTINCT FROM before_row.currency AND EXISTS(SELECT 1 FROM public.commercial_documents WHERE organization_id=p_tenant AND opportunity_id=p_target) THEN RAISE EXCEPTION 'OPPORTUNITY_CURRENCY_LOCKED';END IF;
 IF p_payload?'status' AND coalesce(p_payload->>'status','') NOT IN ('ACTIVE','PENDING','SUSPENDED') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload?'stage' AND coalesce(p_payload->>'stage','') NOT IN ('discovery','qualification','proposal','negotiation','won','lost') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 new_stage:=coalesce(p_payload->>'stage',before_row.stage);
 new_outcome:=p_payload->>'outcome';
 IF new_outcome IS NOT NULL THEN
  IF new_outcome NOT IN ('won','lost','abandoned') OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('outcome','outcomeDetails')) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF jsonb_typeof(p_payload->'outcomeDetails') IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload->'outcomeDetails') k WHERE k NOT IN ('lossReason','competitor','clientFeedback','priceGap','delayGap','solutionGap','comment')) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
  IF new_outcome IN ('lost','abandoned') AND btrim(coalesce(p_payload->'outcomeDetails'->>'lossReason',''))='' THEN RAISE EXCEPTION 'OUTCOME_REASON_REQUIRED';END IF;
  PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'APPROVE');
  IF before_row.commercial_outcome IS NOT NULL OR before_row.stage IN ('won','lost') THEN RAISE EXCEPTION 'OPPORTUNITY_OUTCOME_IMMUTABLE';END IF;
 ELSIF reviewed OR before_row.commercial_outcome IS NOT NULL THEN
  RAISE EXCEPTION 'REVIEWED_OPPORTUNITY_IMMUTABLE';
 END IF;
 IF new_outcome='won' OR (new_stage='won' AND new_stage IS DISTINCT FROM before_row.stage) THEN
  SELECT * INTO q FROM public.commercial_documents WHERE organization_id=p_tenant AND opportunity_id=p_target AND document_type='quote' AND client_accepted_at IS NOT NULL AND status NOT IN ('ARCHIVED','REVOKED','SUSPENDED') ORDER BY client_accepted_at DESC,id LIMIT 1;
  IF q.id IS NULL THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
  SELECT * INTO ptf FROM p6one_delivery.ptf_versions WHERE organization_id=p_tenant AND quote_id=q.id ORDER BY version DESC LIMIT 1;
  IF ptf.id IS NOT NULL THEN
   SELECT * INTO client_event FROM p6one_delivery.ptf_client_events WHERE organization_id=p_tenant AND ptf_version_id=ptf.id ORDER BY event_sequence DESC LIMIT 1;
   IF ptf.status<>'APPROVED' OR client_event.id IS NULL OR client_event.event_type<>'ACCEPTED' OR client_event.client_id IS DISTINCT FROM before_row.third_party_id THEN RAISE EXCEPTION 'PTF_CLIENT_ACCEPTANCE_REQUIRED';END IF;
  END IF;
 END IF;
 IF (new_outcome IN ('lost','abandoned') OR (new_stage='lost' AND new_stage IS DISTINCT FROM before_row.stage)) AND (
  EXISTS(SELECT 1 FROM public.commercial_documents WHERE organization_id=p_tenant AND opportunity_id=p_target AND (document_type='order' OR client_accepted_at IS NOT NULL))
  OR EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id=p_tenant AND opportunity_id=p_target)
  OR EXISTS(SELECT 1 FROM p6one_delivery.ptf_client_events e JOIN p6one_delivery.ptf_versions v ON v.id=e.ptf_version_id AND v.organization_id=e.organization_id JOIN public.commercial_documents d ON d.id=v.quote_id AND d.organization_id=v.organization_id WHERE e.organization_id=p_tenant AND d.opportunity_id=p_target AND e.event_type='ACCEPTED')) THEN RAISE EXCEPTION 'ENGAGED_OPPORTUNITY_CANNOT_BE_LOST';END IF;
 IF new_outcome IS NOT NULL THEN
  -- The existing row trigger still prohibits every reviewed economic field change.
  UPDATE public.commercial_opportunities SET commercial_outcome=new_outcome,outcome_recorded_at=clock_timestamp(),outcome_details=p_payload->'outcomeDetails',updated_at=clock_timestamp() WHERE id=p_target AND organization_id=p_tenant RETURNING * INTO after_row;
  result:=jsonb_build_object('id',p_target,'stage',after_row.stage,'status',after_row.status,'outcome',new_outcome,'clientEventId',client_event.id,'isFixture',client_event.is_fixture);
  INSERT INTO p6one_delivery.commands(organization_id,actor_id,request_id,operation,payload,result) VALUES(p_tenant,auth.uid(),p_request,'UPDATE_OPPORTUNITY',body,result);
 ELSE
  result:=p6one_delivery.command(p_tenant,'UPDATE_OPPORTUNITY',p_request,p_target,p_payload,p_reason);
  UPDATE public.commercial_opportunities SET currency=CASE WHEN p_payload?'currency' THEN p_payload->>'currency' ELSE currency END,stage=CASE WHEN p_payload?'stage' THEN p_payload->>'stage' ELSE stage END,status=CASE WHEN p_payload?'status' THEN p_payload->>'status' ELSE status END,updated_at=statement_timestamp() WHERE id=p_target AND organization_id=p_tenant RETURNING * INTO after_row;
 END IF;
 IF after_row.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'UPDATE_OPPORTUNITY_V2','opportunity',p_target,'success',jsonb_build_object('source','BUSINESS_COMPLETION','reason',btrim(p_reason),'request_id',p_request,'before',to_jsonb(before_row),'after',to_jsonb(after_row),'governed_outcome',reviewed,'client_event_id',client_event.id,'is_fixture',client_event.is_fixture,'authority_source',CASE WHEN public.is_platform_superadmin() THEN 'platform_superadmin' ELSE 'membership' END));
 RETURN result;
END $$;
-- Existing signature and EXECUTE grants preserved; row immutability trigger untouched.
CREATE OR REPLACE FUNCTION public.p6_business_read(p_tenant uuid,p_module text,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE model jsonb;ids uuid[];rows_with_outcome jsonb;history jsonb;
BEGIN
 model:=p6one_delivery.read_model(p_tenant,p_module,p_offset);
 IF p_module='commerce' THEN
  SELECT coalesce(array_agg((r->>'id')::uuid),ARRAY[]::uuid[]) INTO ids FROM jsonb_array_elements(model->'rows')r;
  history:=p6one_delivery.opportunity_page_history(p_tenant,ids);
  SELECT coalesce(jsonb_agg(r||jsonb_build_object('outcome',o.commercial_outcome,'outcomeRecordedAt',o.outcome_recorded_at,'outcomeDetails',o.outcome_details,'canRecordOutcome',o.commercial_outcome IS NULL AND public.p6one_authorize(p_tenant,'commerce','WRITE') AND public.p6one_authorize(p_tenant,'commerce','APPROVE') AND r->>'stage' NOT IN ('won','lost'))),'[]'::jsonb) INTO rows_with_outcome FROM jsonb_array_elements(model->'rows')r JOIN public.commercial_opportunities o ON o.id=(r->>'id')::uuid AND o.organization_id=p_tenant;
  model:=model||jsonb_build_object('rows',rows_with_outcome,'opportunityUpdateV2',true,'opportunityHistory',history,'ptfV1',true,'avvV1',true);
 END IF;
 RETURN model;
END $$;
COMMIT;
