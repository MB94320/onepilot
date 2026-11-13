-- Local forward delta. Never rewrite or reapply the closed LOT6B candidate.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('p6one_delivery.command(uuid,text,uuid,uuid,jsonb,text)') IS NULL THEN
  RAISE EXCEPTION 'LOT6B_CONTRACT_REQUIRED';
 END IF;
END $$;

CREATE FUNCTION p6one_delivery.opportunity_update(p_tenant uuid,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior p6one_delivery.commands%ROWTYPE;before_row public.commercial_opportunities%ROWTYPE;
 after_row public.commercial_opportunities%ROWTYPE;result jsonb;body jsonb;new_stage text;
BEGIN
 -- Same authoritative permission and target scope as the existing edit command.
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_target,'WRITE');
 IF p_request IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
 OR length(p_payload::text)>100000 OR btrim(coalesce(p_reason,''))='' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) key WHERE key NOT IN
 ('title','description','probability','amount','estimatedCost','closeDate','currency','stage','status')) THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.lock_target(p_tenant,'opportunity',p_target);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_tenant::text||auth.uid()::text||p_request::text,0));
 body:=jsonb_build_object('target',p_target,'body',p_payload,'reason',p_reason);
 SELECT * INTO prior FROM p6one_delivery.commands WHERE organization_id=p_tenant AND actor_id=auth.uid() AND request_id=p_request;
 IF FOUND THEN
  IF prior.operation<>'UPDATE_OPPORTUNITY' OR prior.payload<>body THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT';END IF;
  RETURN prior.result;
 END IF;
 SELECT * INTO before_row FROM public.commercial_opportunities WHERE id=p_target AND organization_id=p_tenant FOR UPDATE;
 IF before_row.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 -- Preserve reviewed dossier immutability, including its pipeline metadata.
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id
 WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=p_target AND r.decision IS NOT NULL AND t.kind IN ('AVV','HANDOVER'))
 THEN RAISE EXCEPTION 'REVIEWED_OPPORTUNITY_IMMUTABLE';END IF;
 IF p_payload?'currency' AND coalesce(p_payload->>'currency','')!~'^[A-Z]{3}$' THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload?'currency' AND p_payload->>'currency' IS DISTINCT FROM before_row.currency
 AND EXISTS(SELECT 1 FROM public.commercial_documents WHERE organization_id=p_tenant AND opportunity_id=p_target)
 THEN RAISE EXCEPTION 'OPPORTUNITY_CURRENCY_LOCKED';END IF;
 IF p_payload?'status' AND coalesce(p_payload->>'status','') NOT IN ('ACTIVE','PENDING','SUSPENDED') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 IF p_payload?'stage' AND coalesce(p_payload->>'stage','') NOT IN ('discovery','qualification','proposal','negotiation','won','lost') THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 new_stage:=coalesce(p_payload->>'stage',before_row.stage);
 -- Recording a won outcome must not manufacture a client agreement.
 IF new_stage='won' AND new_stage IS DISTINCT FROM before_row.stage AND NOT EXISTS
 (SELECT 1 FROM public.commercial_documents WHERE organization_id=p_tenant AND opportunity_id=p_target
 AND document_type='quote' AND client_accepted_at IS NOT NULL AND status NOT IN ('ARCHIVED','REVOKED','SUSPENDED'))
 THEN RAISE EXCEPTION 'CLIENT_EVIDENCE_REQUIRED';END IF;
 -- Existing validation, request identity, economic trigger and audit stay authoritative.
 result:=p6one_delivery.command(p_tenant,'UPDATE_OPPORTUNITY',p_request,p_target,p_payload,p_reason);
 UPDATE public.commercial_opportunities SET
 currency=CASE WHEN p_payload?'currency' THEN p_payload->>'currency' ELSE currency END,
 stage=CASE WHEN p_payload?'stage' THEN p_payload->>'stage' ELSE stage END,
 status=CASE WHEN p_payload?'status' THEN p_payload->>'status' ELSE status END,
 updated_at=statement_timestamp()
 WHERE id=p_target AND organization_id=p_tenant RETURNING * INTO after_row;
 IF after_row.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
 VALUES(auth.uid(),p_tenant,'UPDATE_OPPORTUNITY_V2','opportunity',p_target,'success',jsonb_build_object(
 'source','BUSINESS_COMPLETION','reason',btrim(p_reason),'request_id',p_request,
 'before',to_jsonb(before_row),'after',to_jsonb(after_row),
 'authority_source',CASE WHEN public.is_platform_superadmin() THEN 'platform_superadmin' ELSE 'membership' END));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.opportunity_update(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.opportunity_update(uuid,uuid,uuid,jsonb,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.p6_business_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF p_operation='UPDATE_OPPORTUNITY' THEN RETURN p6one_delivery.opportunity_update(p_tenant,p_request,p_target,p_payload,p_reason);END IF;
 RETURN p6one_delivery.command(p_tenant,p_operation,p_request,p_target,p_payload,p_reason);
END $$;
REVOKE ALL ON FUNCTION public.p6_business_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_business_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;

CREATE FUNCTION p6one_delivery.opportunity_page_history(p_tenant uuid,p_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE item uuid;events jsonb;
BEGIN
 IF cardinality(p_ids)>50 THEN RAISE EXCEPTION 'VALIDATION_ERROR';END IF;
 PERFORM p6one_delivery.guard(p_tenant,'commerce','READ');
 FOREACH item IN ARRAY p_ids LOOP PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',item,'READ');END LOOP;
 -- Explicit projection: no costs, user emails, tokens or unbounded audit metadata.
 SELECT coalesce(jsonb_agg(to_jsonb(e)),'[]'::jsonb) INTO events FROM (
 SELECT id::text id,target_id opportunity_id,actor_user_id actor_id,occurred_at,action_key,
 metadata->>'reason' reason,metadata->'before'->>'stage' before_stage,metadata->'after'->>'stage' after_stage,
 metadata->'before'->>'status' before_status,metadata->'after'->>'status' after_status
 FROM public.canonical_audit_events WHERE organization_id=p_tenant AND target_id=ANY(p_ids)
 AND target_type IN ('opportunity','create_opportunity','update_opportunity')
 ORDER BY occurred_at DESC,id DESC LIMIT 200)e;
 RETURN events;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.opportunity_page_history(uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.opportunity_page_history(uuid,uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.p6_business_read(p_tenant uuid,p_module text,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE model jsonb;ids uuid[];
BEGIN
 model:=p6one_delivery.read_model(p_tenant,p_module,p_offset);
 IF p_module='commerce' THEN
  SELECT coalesce(array_agg((r->>'id')::uuid),ARRAY[]::uuid[]) INTO ids FROM jsonb_array_elements(model->'rows')r;
  model:=model||jsonb_build_object('opportunityUpdateV2',true,'opportunityHistory',p6one_delivery.opportunity_page_history(p_tenant,ids));
 END IF;
 RETURN model;
END $$;
REVOKE ALL ON FUNCTION public.p6_business_read(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_business_read(uuid,text,integer) TO authenticated;
COMMIT;
