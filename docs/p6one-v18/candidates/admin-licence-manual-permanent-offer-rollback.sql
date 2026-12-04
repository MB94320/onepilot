-- Preserve all recorded subscriptions, the permanent offer marker and the audit history.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('p6one_verified_tenant_admin.assign_manual_licence(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)','7f290ccbb80b8af41b099caeaac8feb5'),
     ('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)','77fb0b08b9a26097e466455a60457b04'),
     ('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid)','e06f13195c359472e6080b978624d03b'),
     ('public.p6_admin_manual_subscription_targets(boolean)','29018e1e1f4753c109471b3157f3db70'),
     ('public.p6_admin_manual_subscription_lifecycle_targets()','311f11e4856fd798ce8a769524e05640'),
     ('public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)','4e74c41fef3e12f2f0e7b435aa1a7cde')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM18_PERMANENT_BASELINE_DRIFT'; END IF;
END
$precondition$;
CREATE OR REPLACE FUNCTION public.assign_platform_subscription(p_organization_id uuid, p_plan_version_id uuid, p_billing_cycle text, p_status text, p_starts_at timestamp with time zone, p_renews_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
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
  v_seats_used bigint;
  v_seats_reserved bigint;
BEGIN
  IF v_actor IS NULL
     OR NOT p6one_verified_tenant_admin.manual_licence_allowed(p_organization_id)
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

  IF (v_plan_code LIKE 'qa-manual-pilot-%' AND p_status IS DISTINCT FROM 'trialing')
     OR ((v_plan_code LIKE 'qa-manual-offered-%' OR v_plan_code LIKE 'qa-manual-partner-%')
         AND p_status IS DISTINCT FROM 'active')
  THEN RAISE EXCEPTION 'CUSTOM_LICENCE_INVALID' USING ERRCODE='22023'; END IF;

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

    -- The organization row is already locked FOR UPDATE, as in membership and invitation commands.
    -- Read after insertion so the canonical projection also covers a first assignment.
    SELECT s.seats_used,s.seats_reserved INTO v_seats_used,v_seats_reserved
    FROM public.canonical_tenant_seats s
    WHERE s.organization_id=p_organization_id AND s.seats_limit=v_seats;
    IF NOT FOUND OR v_seats_used IS NULL OR v_seats_reserved IS NULL
       OR v_seats_used<0 OR v_seats_reserved<0
    THEN RAISE EXCEPTION 'SEAT_CAPACITY_UNAVAILABLE' USING ERRCODE='55000'; END IF;
    IF v_seats_used+v_seats_reserved>v_seats
    THEN RAISE EXCEPTION 'SEAT_LIMIT_EXCEEDED' USING ERRCODE='22023'; END IF;

    INSERT INTO public.authorization_audit_logs(
      user_id,organization_id,module_key,action_key,resource_type,resource_id,
      decision,decision_source,reason,session_id,metadata
    ) VALUES (
      v_actor,p_organization_id,'administration','subscription_assigned','platform_subscription',v_subscription_id,
      'allow','platform_superadmin',v_reason,v_session,
      jsonb_build_object('previous_subscription_id',v_previous.id,'plan_version_id',p_plan_version_id,
        'billing_cycle','manual','status',p_status,'starts_at',v_start,'ends_at',p_ends_at,'seats_limit',v_seats,
        'seats_used',v_seats_used,'seats_reserved',v_seats_reserved)
    );
  END IF;

  RETURN jsonb_build_object('subscription_id',v_subscription_id,'organization_id',p_organization_id,
    'plan_key',v_plan_code,'seats_limit',v_seats,'status',p_status);
END
$function$;

CREATE OR REPLACE FUNCTION public.p6_admin_manual_subscription_lifecycle_targets()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  SELECT ARRAY(
    SELECT s.id
    FROM public.platform_subscriptions s JOIN public.organizations o ON o.id=s.organization_id
    WHERE (o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
            OR (o.slug LIKE 'qa-%' AND o.type='company'))
      AND p6one_verified_tenant_admin.manual_licence_allowed(o.id)
      AND s.is_current AND s.source='manual_admin' AND s.billing_cycle='manual' AND s.renews_at IS NULL
      AND s.status IN ('active','trialing','suspended')
      AND s.starts_at<=statement_timestamp() AND isfinite(s.starts_at)
      AND s.ends_at>s.starts_at AND isfinite(s.ends_at)
    ORDER BY s.id
  )
$function$;

CREATE OR REPLACE FUNCTION public.p6_admin_manual_subscription_transition(p_organization_id uuid, p_expected_subscription_id uuid, p_action text, p_ends_at timestamp with time zone, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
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
     OR NOT p6one_verified_tenant_admin.manual_licence_allowed(p_organization_id)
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
  IF v_session IS NULL OR NOT p6one_verified_tenant_admin.manual_licence_allowed(p_organization_id)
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
DROP FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid);
DROP FUNCTION public.p6_admin_manual_subscription_targets(boolean);
DROP FUNCTION p6one_verified_tenant_admin.assign_manual_licence(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid);
NOTIFY pgrst,'reload schema';
COMMIT;
