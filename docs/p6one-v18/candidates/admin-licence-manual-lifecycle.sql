-- Version the current manual DEMO contract after the reviewed capacity guard.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure(
       'public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)'))
       IS DISTINCT FROM '65562c743e7ef1c490455550c9a65c46'
     OR to_regprocedure('public.p6_admin_manual_subscription_lifecycle_targets()') IS NOT NULL
     OR to_regprocedure('public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)') IS NOT NULL
     OR to_regprocedure('p6one_verified_tenant_admin.demo_business_role(uuid)') IS NULL
     OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
     OR to_regclass('public.platform_subscriptions_one_current_per_org') IS NULL
     OR to_regclass('public.authorization_audit_logs') IS NULL
     OR coalesce(strpos(pg_get_functiondef(to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)')),
                        's.ends_at > statement_timestamp()'),0) = 0
     OR coalesce(strpos(pg_get_functiondef(to_regprocedure('p6one_commercial.feature_entitled(uuid,text)')),
                        's.ends_at > statement_timestamp()'),0) = 0
  THEN RAISE EXCEPTION 'ADM18_LIFECYCLE_BASELINE_MISMATCH'; END IF;
END
$preflight$;

CREATE FUNCTION public.p6_admin_manual_subscription_transition(
  p_organization_id uuid,
  p_expected_subscription_id uuid,
  p_action text,
  p_ends_at timestamptz,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_session uuid;
  v_now timestamptz;
  v_reason text := btrim(coalesce(p_reason,''));
  v_previous public.platform_subscriptions%ROWTYPE;
  v_status text;
  v_end timestamptz;
  v_id uuid;
  v_seats integer;
  v_used bigint;
  v_reserved bigint;
BEGIN
  IF v_actor IS NULL
     OR p6one_verified_tenant_admin.demo_business_role(p_organization_id) IS NULL
  THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;
  IF p_expected_subscription_id IS NULL
     OR p_action IS NULL OR p_action NOT IN ('extend','suspend','reactivate','revoke')
     OR (p_action='extend') IS DISTINCT FROM (p_ends_at IS NOT NULL)
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_ACTION_INVALID' USING ERRCODE='22023'; END IF;
  IF length(v_reason) NOT BETWEEN 12 AND 500 THEN RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE='22023'; END IF;

  -- Serialize assignment, invitation allocation and lifecycle actions on this tenant.
  PERFORM FROM public.organizations WHERE id=p_organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;
  v_session := p6one_session_read.require_active(true);
  IF v_session IS NULL OR p6one_verified_tenant_admin.demo_business_role(p_organization_id) IS NULL
  THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;

  SELECT * INTO v_previous FROM public.platform_subscriptions
  WHERE organization_id=p_organization_id AND is_current FOR UPDATE;
  IF NOT FOUND OR v_previous.id IS DISTINCT FROM p_expected_subscription_id
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_STALE' USING ERRCODE='40001'; END IF;
  IF v_previous.source IS DISTINCT FROM 'manual_admin'
     OR v_previous.billing_cycle IS DISTINCT FROM 'manual'
     OR v_previous.renews_at IS NOT NULL
  THEN RAISE EXCEPTION 'PROVIDER_SUBSCRIPTION_PROTECTED' USING ERRCODE='42501'; END IF;

  v_now := clock_timestamp();
  v_end := v_previous.ends_at;
  IF v_previous.starts_at IS NULL OR NOT isfinite(v_previous.starts_at) OR v_previous.starts_at > v_now
     OR v_end IS NULL OR NOT isfinite(v_end) OR v_end <= v_previous.starts_at
     OR v_previous.status IS NULL OR v_previous.status NOT IN ('active','trialing','suspended')
     OR (p_action <> 'revoke' AND v_end <= v_now)
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_STATE_INVALID' USING ERRCODE='22023'; END IF;

  CASE p_action
  WHEN 'extend' THEN
    IF v_previous.status NOT IN ('active','trialing') OR NOT isfinite(p_ends_at) OR p_ends_at <= v_end
    THEN RAISE EXCEPTION 'MANUAL_LICENCE_WINDOW_INVALID' USING ERRCODE='22023'; END IF;
    v_status := v_previous.status;
    v_end := p_ends_at;
  WHEN 'suspend' THEN
    IF v_previous.status NOT IN ('active','trialing')
    THEN RAISE EXCEPTION 'MANUAL_LICENCE_STATE_INVALID' USING ERRCODE='22023'; END IF;
    v_status := 'suspended';
  WHEN 'reactivate' THEN
    IF v_previous.status <> 'suspended'
    THEN RAISE EXCEPTION 'MANUAL_LICENCE_STATE_INVALID' USING ERRCODE='22023'; END IF;
    -- The suspension audit points to the immutable prior revision and retains pilot status.
    SELECT prior.status INTO v_status
    FROM public.authorization_audit_logs audit
    JOIN public.platform_subscriptions prior
      ON prior.id::text=audit.metadata->>'previous_subscription_id'
     AND prior.organization_id=v_previous.organization_id
     AND prior.plan_version_id=v_previous.plan_version_id
     AND prior.billing_cycle='manual' AND prior.source='manual_admin' AND NOT prior.is_current
    WHERE audit.organization_id=v_previous.organization_id
      AND audit.resource_type='platform_subscription' AND audit.resource_id=v_previous.id
      AND audit.module_key='administration' AND audit.action_key='subscription_manual_suspend'
      AND audit.decision='allow' AND audit.decision_source='platform_superadmin'
      AND prior.status IN ('active','trialing');
    IF NOT FOUND THEN RAISE EXCEPTION 'MANUAL_LICENCE_HISTORY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
  WHEN 'revoke' THEN
    v_status := 'cancelled';
    v_end := least(v_now,v_end);
  END CASE;

  UPDATE public.platform_subscriptions SET is_current=false,updated_at=v_now WHERE id=v_previous.id;
  INSERT INTO public.platform_subscriptions(
    organization_id,plan_version_id,billing_cycle,status,starts_at,ends_at,is_current,source,reason,created_by
  ) VALUES (
    v_previous.organization_id,v_previous.plan_version_id,'manual',v_status,v_previous.starts_at,v_end,
    true,'manual_admin',v_reason,v_actor
  ) RETURNING id INTO v_id;

  IF v_status IN ('active','trialing') THEN
    SELECT s.seats_limit,s.seats_used,s.seats_reserved INTO v_seats,v_used,v_reserved
    FROM public.canonical_tenant_seats s WHERE s.organization_id=v_previous.organization_id;
    IF NOT FOUND OR v_seats IS NULL OR v_used IS NULL OR v_reserved IS NULL
       OR v_seats<0 OR v_used<0 OR v_reserved<0
    THEN RAISE EXCEPTION 'SEAT_CAPACITY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
    IF v_used+v_reserved>v_seats THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;
  END IF;

  INSERT INTO public.authorization_audit_logs(
    user_id,organization_id,module_key,action_key,resource_type,resource_id,
    decision,decision_source,reason,session_id,metadata
  ) VALUES (
    v_actor,v_previous.organization_id,'administration','subscription_manual_'||p_action,'platform_subscription',v_id,
    'allow','platform_superadmin',v_reason,v_session,
    jsonb_build_object('previous_subscription_id',v_previous.id,'plan_version_id',v_previous.plan_version_id,
      'previous_status',v_previous.status,'status',v_status,'previous_ends_at',v_previous.ends_at,'ends_at',v_end,
      'seats_limit',v_seats,'seats_used',v_used,'seats_reserved',v_reserved)
  );

  RETURN jsonb_build_object('subscription_id',v_id,'organization_id',v_previous.organization_id,
    'plan_version_id',v_previous.plan_version_id,'status',v_status,'ends_at',v_end);
END
$function$;
-- Discover only governed current revisions, so an unavailable RPC never enables the UI.
CREATE FUNCTION public.p6_admin_manual_subscription_lifecycle_targets()
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
  SELECT ARRAY(
    SELECT s.id
    FROM public.platform_subscriptions s JOIN public.organizations o ON o.id=s.organization_id
    WHERE o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
      AND p6one_verified_tenant_admin.demo_business_role(o.id) IS NOT NULL
      AND s.is_current AND s.source='manual_admin' AND s.billing_cycle='manual' AND s.renews_at IS NULL
      AND s.status IN ('active','trialing','suspended')
      AND s.starts_at<=statement_timestamp() AND isfinite(s.starts_at)
      AND s.ends_at>s.starts_at AND isfinite(s.ends_at)
    ORDER BY s.id
  )
$function$;
REVOKE ALL ON FUNCTION public.p6_admin_manual_subscription_lifecycle_targets() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_manual_subscription_lifecycle_targets() TO authenticated;

REVOKE ALL ON FUNCTION public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)
  TO authenticated;

COMMIT;
