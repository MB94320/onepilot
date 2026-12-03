-- Restore the published assignment RPC contract for bounded manual DEMO licences.
-- Deploy after admin-licence-subscription-window.sql. Charged and provider-managed subscriptions are excluded.
BEGIN;
SET LOCAL lock_timeout='3s';

DO $preflight$
BEGIN
  IF to_regprocedure('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)') IS NOT NULL
     OR to_regprocedure('public.p6_admin_manual_subscription_targets()') IS NOT NULL
     OR to_regprocedure('p6one_verified_tenant_admin.demo_business_role(uuid)') IS NULL
     OR to_regprocedure('p6one_session_read.require_active(boolean)') IS NULL
     OR to_regclass('public.platform_subscriptions_one_current_per_org') IS NULL
     OR to_regclass('public.authorization_audit_logs') IS NULL
     OR coalesce(strpos(pg_get_functiondef(to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)')),
                        's.ends_at > statement_timestamp()'),0) = 0
     OR coalesce(strpos(pg_get_functiondef(to_regprocedure('p6one_commercial.feature_entitled(uuid,text)')),
                        's.ends_at > statement_timestamp()'),0) = 0
  THEN RAISE EXCEPTION 'ADM18_MANUAL_ASSIGNMENT_BASELINE_MISMATCH'; END IF;
END
$preflight$;

CREATE FUNCTION public.assign_platform_subscription(
  p_organization_id uuid,
  p_plan_version_id uuid,
  p_billing_cycle text,
  p_status text,
  p_starts_at timestamptz,
  p_renews_at timestamptz,
  p_ends_at timestamptz,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_session uuid;
  v_now timestamptz := statement_timestamp();
  v_start timestamptz := coalesce(p_starts_at,v_now);
  v_reason text := btrim(coalesce(p_reason,''));
  v_previous public.platform_subscriptions%ROWTYPE;
  v_subscription_id uuid;
  v_plan_code text;
  v_seats integer;
BEGIN
  IF v_actor IS NULL
     OR p6one_verified_tenant_admin.demo_business_role(p_organization_id) IS NULL
  THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;
  v_session := p6one_session_read.require_active(true);

  IF p_billing_cycle IS DISTINCT FROM 'manual'
     OR p_status IS NULL OR p_status NOT IN ('trialing','active')
     OR p_renews_at IS NOT NULL
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_REQUIRED' USING ERRCODE='22023'; END IF;
  IF length(v_reason) NOT BETWEEN 12 AND 500
  THEN RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE='22023'; END IF;
  IF NOT isfinite(v_start) OR v_start > v_now
     OR p_ends_at IS NULL OR NOT isfinite(p_ends_at) OR p_ends_at <= v_now
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_WINDOW_INVALID' USING ERRCODE='22023'; END IF;

  PERFORM FROM public.organizations WHERE id=p_organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;

  SELECT * INTO v_previous FROM public.platform_subscriptions
  WHERE organization_id=p_organization_id AND is_current FOR UPDATE;
  IF FOUND AND (v_previous.source IS DISTINCT FROM 'manual_admin'
                OR v_previous.billing_cycle IS DISTINCT FROM 'manual')
  THEN RAISE EXCEPTION 'PROVIDER_SUBSCRIPTION_PROTECTED' USING ERRCODE='42501'; END IF;

  SELECT p.code,v.included_seats INTO v_plan_code,v_seats
  FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
  WHERE v.id=p_plan_version_id AND p.status='active'
    AND v.effective_from <= v_now AND (v.effective_to IS NULL OR v.effective_to > v_now)
  FOR SHARE OF p,v;
  IF NOT FOUND THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE' USING ERRCODE='22023'; END IF;

  IF v_previous.id IS NOT NULL
     AND v_previous.plan_version_id=p_plan_version_id AND v_previous.status=p_status
     AND (p_starts_at IS NULL OR v_previous.starts_at=p_starts_at)
     AND v_previous.renews_at IS NULL AND v_previous.ends_at=p_ends_at
     AND v_previous.reason=v_reason
  THEN
    v_subscription_id := v_previous.id;
  ELSE
    UPDATE public.platform_subscriptions SET is_current=false,updated_at=v_now WHERE id=v_previous.id;

    INSERT INTO public.platform_subscriptions(
      organization_id,plan_version_id,billing_cycle,status,starts_at,ends_at,is_current,source,reason,created_by
    ) VALUES (
      p_organization_id,p_plan_version_id,'manual',p_status,v_start,p_ends_at,true,'manual_admin',v_reason,v_actor
    ) RETURNING id INTO v_subscription_id;

    INSERT INTO public.authorization_audit_logs(
      user_id,organization_id,module_key,action_key,resource_type,resource_id,
      decision,decision_source,reason,session_id,metadata
    ) VALUES (
      v_actor,p_organization_id,'administration','subscription_assigned','platform_subscription',v_subscription_id,
      'allow','platform_superadmin',v_reason,v_session,
      jsonb_build_object('previous_subscription_id',v_previous.id,'plan_version_id',p_plan_version_id,
        'billing_cycle','manual','status',p_status,'starts_at',v_start,'ends_at',p_ends_at,'seats_limit',v_seats)
    );
  END IF;

  RETURN jsonb_build_object('subscription_id',v_subscription_id,'organization_id',p_organization_id,
    'plan_key',v_plan_code,'seats_limit',v_seats,'status',p_status);
END
$function$;
REVOKE ALL ON FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)
  TO authenticated;

-- Offer the action only for tenants the current Founder session can manage.
CREATE FUNCTION public.p6_admin_manual_subscription_targets()
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
SET row_security = off
AS $function$
  SELECT ARRAY(
    SELECT o.id FROM public.organizations o
    WHERE o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
      AND p6one_verified_tenant_admin.demo_business_role(o.id) IS NOT NULL
      AND NOT EXISTS (
        SELECT FROM public.platform_subscriptions s WHERE s.organization_id=o.id AND s.is_current
          AND (s.source IS DISTINCT FROM 'manual_admin' OR s.billing_cycle IS DISTINCT FROM 'manual')
      )
    ORDER BY o.id
  )
$function$;
REVOKE ALL ON FUNCTION public.p6_admin_manual_subscription_targets() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_admin_manual_subscription_targets() TO authenticated;
COMMIT;