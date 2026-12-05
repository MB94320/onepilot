-- Private transition for an event already verified by a trusted server channel.
-- A verified subscription link must already have been written by that channel.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';

ALTER TABLE public.platform_subscriptions
 ADD COLUMN IF NOT EXISTS provider_contract_fingerprint text;
DO $binding$
BEGIN
 IF NOT EXISTS (
  SELECT FROM pg_constraint c
  WHERE c.conrelid='public.platform_subscriptions'::regclass
    AND c.conname='platform_subscriptions_provider_contract_format'
 ) THEN
  ALTER TABLE public.platform_subscriptions
   ADD CONSTRAINT platform_subscriptions_provider_contract_format
   CHECK (provider_contract_fingerprint IS NULL OR (
    source='stripe_future' AND provider_contract_fingerprint ~ '^[0-9a-f]{64}$'
   ));
 END IF;
END $binding$;
CREATE UNIQUE INDEX IF NOT EXISTS platform_subscriptions_provider_contract_unique
 ON public.platform_subscriptions(provider_contract_fingerprint)
 WHERE provider_contract_fingerprint IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS authorization_audit_provider_subscription_event_unique
 ON public.authorization_audit_logs((metadata->>'provider_event_fingerprint'))
 WHERE module_key='administration' AND action_key='subscription_provider_change'
   AND decision='allow' AND decision_source='system';

CREATE FUNCTION p6one_commercial.apply_verified_subscription_change(
 p_organization uuid,p_subscription uuid,p_provider_contract text,p_provider_event text,
 p_occurred_at timestamptz,p_previous_plan uuid,p_previous_cycle text,p_next_plan uuid,p_next_cycle text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog SET TimeZone='UTC' AS $provider$
DECLARE
 v_before public.platform_subscriptions%ROWTYPE;
 v_existing public.authorization_audit_logs%ROWTYPE;
 v_contract_fingerprint text;
 v_event_fingerprint text;
 v_proof jsonb;
 v_last_occurred_at timestamptz;
 v_seats integer;
 v_used bigint;
 v_reserved bigint;
 v_now timestamptz:=statement_timestamp();
BEGIN
 IF current_user<>'postgres'
 THEN RAISE EXCEPTION 'PROVIDER_CHANNEL_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_organization IS NULL OR p_subscription IS NULL
    OR p_provider_contract IS NULL OR p_provider_contract !~ '^sub_[a-zA-Z0-9_]{1,120}$'
    OR p_provider_event IS NULL OR p_provider_event !~ '^evt_[a-zA-Z0-9_]{1,120}$'
    OR p_occurred_at IS NULL OR NOT isfinite(p_occurred_at) OR p_occurred_at>v_now
    OR p_previous_plan IS NULL OR p_next_plan IS NULL
    OR p_previous_cycle IS NULL OR p_previous_cycle NOT IN ('monthly','annual')
    OR p_next_cycle IS NULL OR p_next_cycle NOT IN ('monthly','annual')
    OR (p_previous_plan=p_next_plan AND p_previous_cycle=p_next_cycle)
 THEN RAISE EXCEPTION 'PROVIDER_EVENT_INVALID' USING ERRCODE='22023'; END IF;

 v_contract_fingerprint:=encode(sha256(convert_to('stripe:'||p_provider_contract,'UTF8')),'hex');
 v_event_fingerprint:=encode(sha256(convert_to('stripe:'||p_provider_event,'UTF8')),'hex');
 v_proof:=jsonb_build_object('provider_contract_fingerprint',v_contract_fingerprint,
  'provider_event_fingerprint',v_event_fingerprint,'provider_occurred_at',p_occurred_at,
  'source','stripe_future','previous_plan_version_id',p_previous_plan,'plan_version_id',p_next_plan,
  'previous_billing_cycle',p_previous_cycle,'billing_cycle',p_next_cycle);
 PERFORM pg_advisory_xact_lock(hashtextextended('p6one-provider-event:'||v_event_fingerprint,0));

 SELECT * INTO v_existing FROM public.authorization_audit_logs a
 WHERE a.module_key='administration' AND a.action_key='subscription_provider_change'
   AND a.decision='allow' AND a.decision_source='system'
   AND a.metadata->>'provider_event_fingerprint'=v_event_fingerprint;
 IF FOUND THEN
  IF v_existing.organization_id IS DISTINCT FROM p_organization
     OR v_existing.resource_type IS DISTINCT FROM 'platform_subscription'
     OR v_existing.resource_id IS DISTINCT FROM p_subscription
     OR v_existing.metadata IS DISTINCT FROM v_proof
  THEN RAISE EXCEPTION 'PROVIDER_EVENT_CONFLICT' USING ERRCODE='40001'; END IF;
  RETURN jsonb_build_object('applied',false,'organization_id',p_organization,'subscription_id',p_subscription);
 END IF;

 -- Serialize with existing licence and seat allocation commands.
 PERFORM FROM public.organizations o WHERE o.id=p_organization FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PROVIDER_CONTRACT_NOT_LINKED' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_before FROM public.platform_subscriptions s
 WHERE s.organization_id=p_organization AND s.id=p_subscription AND s.is_current FOR UPDATE;
 IF NOT FOUND OR v_before.source<>'stripe_future'
    OR v_before.provider_contract_fingerprint IS DISTINCT FROM v_contract_fingerprint
 THEN RAISE EXCEPTION 'PROVIDER_CONTRACT_NOT_LINKED' USING ERRCODE='42501'; END IF;

 SELECT max((a.metadata->>'provider_occurred_at')::timestamptz) INTO v_last_occurred_at
 FROM public.authorization_audit_logs a
 WHERE a.organization_id=p_organization AND a.resource_type='platform_subscription'
   AND a.resource_id=p_subscription AND a.module_key='administration'
   AND a.action_key='subscription_provider_change' AND a.decision='allow' AND a.decision_source='system';
 IF v_before.status NOT IN ('trialing','active') OR v_before.manual_offer_permanent
    OR v_before.starts_at>v_now OR v_before.ends_at<=v_now
    OR (v_last_occurred_at IS NOT NULL AND p_occurred_at<=v_last_occurred_at)
    OR v_before.plan_version_id IS DISTINCT FROM p_previous_plan
    OR v_before.billing_cycle IS DISTINCT FROM p_previous_cycle
 THEN RAISE EXCEPTION 'PROVIDER_CONTRACT_STALE' USING ERRCODE='40001'; END IF;

 SELECT v.included_seats INTO v_seats
 FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
 WHERE v.id=p_next_plan AND p.status='active'
   AND v.effective_from<=v_now AND (v.effective_to IS NULL OR v.effective_to>v_now)
 FOR SHARE OF p,v;
 IF v_seats IS NULL OR v_seats<0
 THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE' USING ERRCODE='22023'; END IF;

 UPDATE public.platform_subscriptions
 SET plan_version_id=p_next_plan,billing_cycle=p_next_cycle,updated_at=v_now
 WHERE id=p_subscription AND organization_id=p_organization;

 SELECT s.seats_used,s.seats_reserved INTO v_used,v_reserved
 FROM public.canonical_tenant_seats s WHERE s.organization_id=p_organization AND s.seats_limit=v_seats;
 IF v_used IS NULL OR v_reserved IS NULL OR v_used<0 OR v_reserved<0
 THEN RAISE EXCEPTION 'SEAT_CAPACITY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
 IF v_used+v_reserved>v_seats THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;

 INSERT INTO public.authorization_audit_logs(
  organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata
 ) VALUES (
  p_organization,'administration','subscription_provider_change','platform_subscription',
  p_subscription,'allow','system','Verified provider plan or cycle change',v_proof
 );
 RETURN jsonb_build_object('applied',true,'organization_id',p_organization,'subscription_id',p_subscription);
END $provider$;
REVOKE ALL ON FUNCTION p6one_commercial.apply_verified_subscription_change(
 uuid,uuid,text,text,timestamptz,uuid,text,uuid,text
) FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
