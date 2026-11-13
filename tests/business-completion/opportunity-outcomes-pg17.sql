-- New delta only; uses the acquired NOVA sources, test writes are fully rolled back.
BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';opp uuid:='bb6ac86e-87de-4c5f-82b4-a3042992d92f';
 owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';member_user uuid:='adec97e4-64d0-4de1-83bc-d53a00c3747f';
 ptf uuid:='b83a10b9-7935-4089-890d-a2e45b347caf';request uuid:=gen_random_uuid();before_row jsonb;after_row jsonb;result jsonb;fixture uuid;client uuid;
 payload jsonb:='{"outcome":"won","outcomeDetails":{"comment":"QA uniquement, aucun accord externe"}}';
BEGIN
 SELECT to_jsonb(o),o.third_party_id INTO before_row,client FROM public.commercial_opportunities o WHERE id=opp;
 IF before_row->>'commercial_outcome' IS NOT NULL THEN RAISE EXCEPTION 'ACQUIRED_OPEN_OUTCOME_REQUIRED';END IF;
 IF has_function_privilege('anon','public.p6_business_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE') OR has_function_privilege('authenticated','p6one_delivery.opportunity_outcome_guard()','EXECUTE') THEN RAISE EXCEPTION 'ACL_LEAK';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,%L,''Cross tenant'')','a5700000-0000-4000-8000-000000000002',opp,payload::text),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"outcome":"won","outcomeDetails":{},"amount":1}'',''Economic overwrite'')',tenant,opp),'VALIDATION_ERROR');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"amount":1}'',''Economic overwrite'')',tenant,opp),'REVIEWED_OPPORTUNITY_IMMUTABLE');
 PERFORM pg_temp.expect_deny(format('UPDATE public.commercial_opportunities SET commercial_outcome=''won'' WHERE id=%L',opp),'USE_GOVERNED_OPPORTUNITY_OUTCOME');
 BEGIN
  PERFORM public.p6_ptf_command(tenant,'CREATE_PTF_VERSION',gen_random_uuid(),ptf,'{}','QA transactionnelle latest draft');
  PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,%L,''PTF courante non acceptee'')',tenant,opp,payload::text),'PTF_CLIENT_ACCEPTANCE_REQUIRED');
  RAISE EXCEPTION 'QA_ROLLBACK_PTF_PROBE';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'QA_ROLLBACK_PTF_PROBE' THEN RAISE;END IF;END;
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,%L,''Sans APPROVE'')',tenant,opp,payload::text),'ROLE_DENIED');
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 result:=public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',request,opp,payload,'Issue QA NOVA motivée');
 IF public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',request,opp,payload,'Issue QA NOVA motivée')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',%L,%L,%L,''Changed reason'')',tenant,request,opp,payload::text),'IDEMPOTENCY_CONFLICT');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''UPDATE_OPPORTUNITY'',gen_random_uuid(),%L,''{"outcome":"lost","outcomeDetails":{"lossReason":"price"}}'',''Rewrite'')',tenant,opp),'OPPORTUNITY_OUTCOME_IMMUTABLE');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.p6_business_read(tenant,'commerce',0)->'rows') r WHERE r->>'id'=opp::text AND r->>'outcome'='won' AND (r->>'canRecordOutcome')::boolean=false) THEN RAISE EXCEPTION 'OUTCOME_READ_MISSING';END IF;
 RESET ROLE;
 SELECT to_jsonb(o) INTO after_row FROM public.commercial_opportunities o WHERE id=opp;
 IF (before_row-ARRAY['commercial_outcome','outcome_recorded_at','outcome_details','updated_at']) IS DISTINCT FROM (after_row-ARRAY['commercial_outcome','outcome_recorded_at','outcome_details','updated_at']) THEN RAISE EXCEPTION 'ECONOMIC_STAGE_OR_STATUS_CHANGED';END IF;
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=opp AND metadata->>'request_id'=request::text)<>1 OR NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=opp AND actor_user_id=owner_user AND metadata->'after'->>'commercial_outcome'='won' AND metadata->>'client_event_id'='ff9dfd3b-4abb-496e-a342-c2f574a22e29' AND occurred_at IS NOT NULL) THEN RAISE EXCEPTION 'AUDIT_INCOMPLETE';END IF;
 SET LOCAL ROLE authenticated;
 -- Minimal structural fixtures only, no second end-to-end affair.
 fixture:=(public.p6_business_command(tenant,'CREATE_OPPORTUNITY',gen_random_uuid(),NULL,jsonb_build_object('title','QA transaction perte','clientId',client,'probability',30,'amount',1200,'estimatedCost',600,'currency','EUR'),'Fixture rollback')->>'id')::uuid;
 PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,'{"outcome":"lost","outcomeDetails":{"lossReason":"price","competitor":"Non communiqué","clientFeedback":"QA fixture de retour client"}}','Perte QA');
 fixture:=(public.p6_business_command(tenant,'CREATE_OPPORTUNITY',gen_random_uuid(),NULL,jsonb_build_object('title','QA transaction abandon','clientId',client,'probability',30,'amount',1200,'estimatedCost',600,'currency','EUR'),'Fixture rollback')->>'id')::uuid;
 PERFORM public.p6_business_command(tenant,'UPDATE_OPPORTUNITY',gen_random_uuid(),fixture,'{"outcome":"abandoned","outcomeDetails":{"lossReason":"internal_abandonment","comment":"QA arbitrage interne"}}','Abandon QA');
 RESET ROLE;
 RAISE NOTICE 'OPPORTUNITY_OUTCOMES_PG17_6_PASS';
END $$;
ROLLBACK;
