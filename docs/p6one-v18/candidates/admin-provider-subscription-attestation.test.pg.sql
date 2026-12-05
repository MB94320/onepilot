-- Run after the existing manual protection proof with the same provider fixture.
RESET ROLE;
\ir admin-provider-subscription-attested-change.sql

SELECT public.assert_case(
 NOT has_function_privilege('authenticated','p6one_commercial.apply_verified_subscription_change(uuid,uuid,text,text,timestamptz,uuid,text,uuid,text)','EXECUTE')
 AND NOT has_function_privilege('anon','p6one_commercial.apply_verified_subscription_change(uuid,uuid,text,text,timestamptz,uuid,text,uuid,text)','EXECUTE')
 AND NOT has_function_privilege('service_role','p6one_commercial.apply_verified_subscription_change(uuid,uuid,text,text,timestamptz,uuid,text,uuid,text)','EXECUTE'),
 'verified provider command remains private from all Data API roles');

BEGIN;
SET LOCAL TimeZone='UTC';
CREATE TEMP TABLE provider_subscription_recipe_input(payload jsonb NOT NULL) ON COMMIT DROP;
\copy provider_subscription_recipe_input(payload) FROM '/tmp/admin-access-delegation/provider-subscription-recipe.json'
DO $test$
DECLARE
 v_company constant uuid:='d3600000-0000-4000-8010-000000000008';
 v_foreign constant uuid:='d3600000-0000-4000-8010-000000000009';
 v_plan_next constant uuid:='40000000-0000-4000-8000-000000000013';
 v_plan_below_capacity constant uuid:='40000000-0000-4000-8000-000000000017';
 v_founder constant uuid:='20000000-0000-4000-8000-000000000001';
 v_session constant uuid:='30000000-0000-4000-8000-000000000001';
 v_event constant text:='evt_p6one_fixture_change';
 v_contract_key constant text:='sub_p6one_fixture_constellation';
 v_occurred_at timestamptz;
 v_contract_fingerprint constant text:=encode(sha256(convert_to('stripe:'||v_contract_key,'UTF8')),'hex');
 v_event_fingerprint constant text:=encode(sha256(convert_to('stripe:'||v_event,'UTF8')),'hex');
 v_contract uuid;
 v_normalized jsonb;
 v_plan_previous uuid;
 v_before jsonb;
 v_after jsonb;
 v_foreign_before jsonb;
 v_result jsonb;
 v_rows bigint;
BEGIN
 SELECT payload INTO STRICT v_normalized FROM pg_temp.provider_subscription_recipe_input;
 v_occurred_at:=(v_normalized->>'occurredAt')::timestamptz;
 UPDATE public.platform_subscriptions s SET id='41000000-0000-4000-8000-000000000018',
   source='stripe_future',renews_at=statement_timestamp()+interval '30 days'
 WHERE s.organization_id=v_company AND s.is_current AND s.source='stripe'
 RETURNING s.id,s.plan_version_id INTO STRICT v_contract,v_plan_previous;

 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_company,v_contract,v_contract_key,v_event,v_occurred_at,v_plan_previous,'monthly',v_plan_next,'annual');
  RAISE EXCEPTION 'A provider source label alone created a trusted provider link';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'PROVIDER_CONTRACT_NOT_LINKED' THEN RAISE; END IF;
 END;

 -- The simulated provider setup creates the trusted link outside the callable command.
 UPDATE public.platform_subscriptions s SET provider_contract_fingerprint=v_contract_fingerprint
 WHERE s.id=v_contract RETURNING to_jsonb(s) INTO STRICT v_before;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id) INTO v_foreign_before
 FROM public.platform_subscriptions s WHERE s.organization_id=v_foreign;
 INSERT INTO public.admin_user_invitations
 VALUES(v_company,'provider-fixture-reserved@example.invalid','pending',NULL,statement_timestamp()+interval '1 day',NULL);

 PERFORM set_config('fixture.uid',v_founder::text,true),set_config('fixture.session',v_session::text,true),
  set_config('fixture.iss','https://rstazhtzkfftspusooqc.supabase.co/auth/v1',true),set_config('fixture.aal','aal2',true);
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.assign_platform_subscription(v_company,v_plan_next,'manual','active',NULL,NULL,NULL,
   'Provider fixture direct write refused',true,v_contract);
  RAISE EXCEPTION 'Manual assignment replaced the provider fixture';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'PROVIDER_SUBSCRIPTION_PROTECTED' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_admin_manual_subscription_transition(v_company,v_contract,'revoke',NULL,'Provider fixture revocation refused');
  RAISE EXCEPTION 'Manual action revoked the provider fixture';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'PROVIDER_SUBSCRIPTION_PROTECTED' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_company,v_contract,v_contract_key,v_event,v_occurred_at,v_plan_previous,'monthly',v_plan_next,'annual');
  RAISE EXCEPTION 'Authenticated caller invoked the private command';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 UPDATE public.platform_subscriptions SET plan_version_id=v_plan_next WHERE id=v_contract;
 GET DIAGNOSTICS v_rows=ROW_COUNT;
 IF v_rows<>0 THEN RAISE EXCEPTION 'Direct SQL changed the provider contract under RLS'; END IF;
 RESET ROLE;

 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_company,v_contract,'sub_p6one_fixture_other',v_event,v_occurred_at,v_plan_previous,'monthly',v_plan_next,'annual');
  RAISE EXCEPTION 'Unknown provider identity accepted';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'PROVIDER_CONTRACT_NOT_LINKED' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_foreign,v_contract,v_contract_key,v_event,v_occurred_at,v_plan_previous,'monthly',v_plan_next,'annual');
  RAISE EXCEPTION 'Foreign provider event accepted';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'PROVIDER_CONTRACT_NOT_LINKED' THEN RAISE; END IF;
 END;
 IF (SELECT to_jsonb(s) FROM public.platform_subscriptions s WHERE id=v_contract) IS DISTINCT FROM v_before
  OR EXISTS(SELECT FROM public.authorization_audit_logs l WHERE l.resource_id=v_contract)
 THEN RAISE EXCEPTION 'Rejected requests changed the contract or wrote a success audit'; END IF;

 v_result:=p6one_commercial.apply_verified_subscription_change(
  (v_normalized->>'organizationId')::uuid,(v_normalized->>'subscriptionId')::uuid,
  v_normalized->>'providerContractId',v_normalized->>'providerEventId',v_occurred_at,
  (v_normalized->>'previousPlanVersionId')::uuid,v_normalized->>'previousCycle',
  (v_normalized->>'nextPlanVersionId')::uuid,v_normalized->>'nextCycle');
 IF v_result IS DISTINCT FROM jsonb_build_object('applied',true,'organization_id',v_company,'subscription_id',v_contract)
 THEN RAISE EXCEPTION 'An attested plan and cycle change did not apply'; END IF;

 SET LOCAL TimeZone='Europe/Paris';
 IF p6one_commercial.apply_verified_subscription_change(
  v_company,v_contract,v_contract_key,v_event,v_occurred_at,v_plan_previous,'monthly',v_plan_next,'annual')
  IS DISTINCT FROM jsonb_build_object('applied',false,'organization_id',v_company,'subscription_id',v_contract)
 THEN RAISE EXCEPTION 'Replay changed the provider contract again'; END IF;
 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_company,v_contract,v_contract_key,v_event,v_occurred_at,v_plan_previous,'monthly',v_plan_next,'monthly');
  RAISE EXCEPTION 'Altered payload for an existing event accepted';
 EXCEPTION WHEN serialization_failure THEN
  IF SQLERRM<>'PROVIDER_EVENT_CONFLICT' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_company,v_contract,v_contract_key,'evt_p6one_fixture_older',v_occurred_at-interval '1 second',
   v_plan_next,'annual',v_plan_previous,'monthly');
  RAISE EXCEPTION 'Stale provider revision accepted';
 EXCEPTION WHEN serialization_failure THEN
  IF SQLERRM<>'PROVIDER_CONTRACT_STALE' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM p6one_commercial.apply_verified_subscription_change(
   v_company,v_contract,v_contract_key,'evt_p6one_fixture_capacity',v_occurred_at+interval '1 second',
   v_plan_next,'annual',v_plan_below_capacity,'monthly');
  RAISE EXCEPTION 'An attested but under-capacity plan was accepted';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM<>'SEAT_LIMIT_EXCEEDED' THEN RAISE; END IF;
 END;

 SET LOCAL TimeZone='UTC';
 SELECT to_jsonb(s) INTO STRICT v_after FROM public.platform_subscriptions s WHERE s.id=v_contract AND s.is_current;
 IF v_after->>'plan_version_id'<>v_plan_next::text OR v_after->>'billing_cycle'<>'annual'
  OR (v_after-ARRAY['updated_at','plan_version_id','billing_cycle'])
     IS DISTINCT FROM (v_before-ARRAY['updated_at','plan_version_id','billing_cycle'])
  OR (SELECT count(*) FROM public.platform_subscriptions WHERE organization_id=v_company)<>1
  OR (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id) FROM public.platform_subscriptions s WHERE s.organization_id=v_foreign)
     IS DISTINCT FROM v_foreign_before
 THEN RAISE EXCEPTION 'The attested transition changed the contract identity or unaffected data'; END IF;
 IF (SELECT count(*) FROM public.authorization_audit_logs l WHERE l.organization_id=v_company AND l.resource_id=v_contract)<>1
  OR NOT EXISTS (
   SELECT FROM public.authorization_audit_logs l WHERE l.organization_id=v_company AND l.resource_id=v_contract
    AND l.action_key='subscription_provider_change' AND l.decision='allow' AND l.decision_source='system'
    AND l.metadata @> jsonb_build_object('provider_event_fingerprint',v_event_fingerprint,
      'provider_contract_fingerprint',v_contract_fingerprint,'source','stripe_future',
      'previous_plan_version_id',v_plan_previous,'plan_version_id',v_plan_next,
      'previous_billing_cycle','monthly','billing_cycle','annual')
  )
 THEN RAISE EXCEPTION 'Missing or repeated canonical audit for the verified provider fixture'; END IF;
END $test$;
COMMIT;

\ir admin-provider-subscription-attested-change-rollback.sql
SELECT public.assert_case(
 to_regprocedure('p6one_commercial.apply_verified_subscription_change(uuid,uuid,text,text,timestamptz,uuid,text,uuid,text)') IS NULL
 AND (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='subscription_provider_change')=1
 AND EXISTS(SELECT FROM public.platform_subscriptions WHERE organization_id='d3600000-0000-4000-8010-000000000008'
   AND is_current AND source='stripe_future' AND billing_cycle='annual' AND provider_contract_fingerprint IS NOT NULL),
 'rollback disables the command while retaining the provider link, contract and audit');
\echo ADM02_PROVIDER_SUBSCRIPTION_FIXTURE_PASS
\echo ADM02_PROVIDER_SUBSCRIPTION_ATTESTED_CHANGE_PASS
