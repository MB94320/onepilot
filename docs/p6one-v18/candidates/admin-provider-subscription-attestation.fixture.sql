-- Disposable fixture implementation. The attestation and the command exist only
-- in the isolated PostgreSQL session. No webhook or network transport is installed.
CREATE TEMP TABLE provider_subscription_fixture_events (
 event_key text PRIMARY KEY CHECK (event_key ~ '^evt_p6one_fixture_[a-z0-9_]+$'),
 provider_contract_key text NOT NULL CHECK (provider_contract_key ~ '^sub_p6one_fixture_[a-z0-9_]+$'),
 organization_id uuid NOT NULL,
 subscription_id uuid NOT NULL,
 previous_plan uuid NOT NULL,
 next_plan uuid NOT NULL,
 previous_cycle text NOT NULL CHECK (previous_cycle IN ('monthly','annual')),
 next_cycle text NOT NULL CHECK (next_cycle IN ('monthly','annual'))
) ON COMMIT DROP;
REVOKE ALL ON TABLE pg_temp.provider_subscription_fixture_events FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION pg_temp.apply_provider_subscription_fixture(
 p_organization uuid,p_subscription uuid,p_event text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fixture$
DECLARE
 v_attestation pg_temp.provider_subscription_fixture_events%ROWTYPE;
 v_before public.platform_subscriptions%ROWTYPE;
 v_after public.platform_subscriptions%ROWTYPE;
 v_seats integer;
 v_used bigint;
 v_reserved bigint;
 v_now timestamptz:=statement_timestamp();
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres'
 THEN RAISE EXCEPTION 'PROVIDER_FIXTURE_ATTESTATION_REQUIRED' USING ERRCODE='42501'; END IF;

 SELECT * INTO v_attestation FROM pg_temp.provider_subscription_fixture_events a
 WHERE a.event_key=p_event AND a.organization_id=p_organization AND a.subscription_id=p_subscription;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROVIDER_FIXTURE_ATTESTATION_REQUIRED' USING ERRCODE='42501'; END IF;

 -- Serialize with the existing admin and membership commands for this tenant.
 PERFORM FROM public.organizations o WHERE o.id=p_organization AND o.type='company'
   AND o.slug='qa-permanent-stripe' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROVIDER_FIXTURE_ATTESTATION_REQUIRED' USING ERRCODE='42501'; END IF;

 IF EXISTS (
  SELECT FROM public.authorization_audit_logs l
  WHERE l.organization_id=p_organization AND l.resource_id=p_subscription
    AND l.action_key='subscription_provider_fixture_change' AND l.decision_source='system'
    AND l.metadata->>'event_key'=v_attestation.event_key
 ) THEN RETURN jsonb_build_object('applied',false,'subscription_id',p_subscription); END IF;

 SELECT * INTO v_before FROM public.platform_subscriptions s
 WHERE s.organization_id=p_organization AND s.id=p_subscription AND s.is_current FOR UPDATE;
 IF NOT FOUND OR v_before.source<>'stripe_future' OR v_before.status NOT IN ('trialing','active')
    OR v_before.manual_offer_permanent OR v_before.starts_at>v_now OR v_before.ends_at<=v_now
    OR v_before.plan_version_id IS DISTINCT FROM v_attestation.previous_plan
    OR v_before.billing_cycle IS DISTINCT FROM v_attestation.previous_cycle
 THEN RAISE EXCEPTION 'PROVIDER_FIXTURE_CONTRACT_STALE' USING ERRCODE='40001'; END IF;

 SELECT v.included_seats INTO v_seats
 FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
 WHERE v.id=v_attestation.next_plan AND p.status='active'
   AND v.effective_from<=v_now AND (v.effective_to IS NULL OR v.effective_to>v_now) FOR SHARE OF p,v;
 IF v_seats IS NULL OR v_seats<0
 THEN RAISE EXCEPTION 'PROVIDER_FIXTURE_PLAN_UNAVAILABLE' USING ERRCODE='22023'; END IF;

 UPDATE public.platform_subscriptions
 SET plan_version_id=v_attestation.next_plan,billing_cycle=v_attestation.next_cycle,updated_at=v_now
 WHERE id=v_before.id AND organization_id=p_organization
 RETURNING * INTO v_after;
 SELECT s.seats_used,s.seats_reserved INTO v_used,v_reserved
 FROM public.canonical_tenant_seats s WHERE s.organization_id=p_organization AND s.seats_limit=v_seats;
 IF v_used IS NULL OR v_reserved IS NULL OR v_used<0 OR v_reserved<0
 THEN RAISE EXCEPTION 'SEAT_CAPACITY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
 IF v_used+v_reserved>v_seats THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;

 INSERT INTO public.authorization_audit_logs(
  organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata
 ) VALUES (
  p_organization,'administration','subscription_provider_fixture_change','platform_subscription',
  v_before.id,'allow','system','Offline provider contract fixture',
  jsonb_build_object('event_key',v_attestation.event_key,'provider_contract_key',v_attestation.provider_contract_key,
   'source',v_before.source,'previous_plan_version_id',v_before.plan_version_id,'plan_version_id',v_after.plan_version_id,
   'previous_billing_cycle',v_before.billing_cycle,'billing_cycle',v_after.billing_cycle)
 );
 RETURN jsonb_build_object('applied',true,'subscription_id',v_after.id);
END $fixture$;
REVOKE ALL ON FUNCTION pg_temp.apply_provider_subscription_fixture(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
