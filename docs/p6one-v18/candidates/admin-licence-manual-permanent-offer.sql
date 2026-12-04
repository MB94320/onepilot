-- An explicit complimentary plan assignment may have no expiry. Default legacy behaviour stays dated.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $precondition$
BEGIN
 IF EXISTS (
   SELECT FROM (VALUES
     ('public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text)','b1fae3f33217ef22a09c51f10122456e'),
     ('public.p6_admin_manual_subscription_targets()','22c7eeefc29c8cebc870a4d36ec154ac'),
     ('public.p6_admin_manual_subscription_lifecycle_targets()','ae51b40a64bf81d9141a4185319e0ac4'),
     ('public.p6_admin_manual_subscription_transition(uuid,uuid,text,timestamptz,text)','89f970aa98115b18d710cbf9f5c00e04')
   ) AS expected(signature,body_hash)
   LEFT JOIN pg_proc f ON f.oid=to_regprocedure(expected.signature)
   WHERE md5(f.prosrc) IS DISTINCT FROM expected.body_hash
 ) THEN RAISE EXCEPTION 'ADM18_PERMANENT_BASELINE_DRIFT'; END IF;
END
$precondition$;
DO $marker$
BEGIN
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.platform_subscriptions'::regclass)
   OR EXISTS (SELECT FROM pg_policy WHERE polrelid='public.platform_subscriptions'::regclass AND polcmd<>'r')
 THEN RAISE EXCEPTION 'ADM18_PERMANENT_SUBSCRIPTION_WRITE_POLICY_DRIFT'; END IF;
 ALTER TABLE public.platform_subscriptions ADD COLUMN IF NOT EXISTS manual_offer_permanent boolean NOT NULL DEFAULT false;
 IF NOT EXISTS (
   SELECT FROM pg_attribute a JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
   WHERE a.attrelid='public.platform_subscriptions'::regclass AND a.attname='manual_offer_permanent'
     AND a.atttypid='boolean'::regtype AND a.attnotnull AND pg_get_expr(d.adbin,d.adrelid)='false'
 ) THEN RAISE EXCEPTION 'ADM18_PERMANENT_MARKER_DRIFT'; END IF;
 IF NOT EXISTS (
   SELECT FROM pg_constraint WHERE conrelid='public.platform_subscriptions'::regclass
     AND conname='platform_subscriptions_permanent_manual_offer_check'
 ) THEN
  ALTER TABLE public.platform_subscriptions ADD CONSTRAINT platform_subscriptions_permanent_manual_offer_check CHECK (
   NOT manual_offer_permanent OR (source IS NOT DISTINCT FROM 'manual_admin'
     AND billing_cycle IS NOT DISTINCT FROM 'manual' AND renews_at IS NULL
     AND ((status IN ('active','suspended') AND ends_at IS NULL) OR (status='cancelled' AND ends_at IS NOT NULL)))
  );
 END IF;
 -- Verify the PostgreSQL 17 expression and validation flags, including after a functional rollback.
 IF NOT EXISTS (
   SELECT FROM pg_constraint c
   WHERE c.conrelid='public.platform_subscriptions'::regclass
     AND c.conname='platform_subscriptions_permanent_manual_offer_check' AND c.contype='c'
     AND c.convalidated AND c.conislocal AND NOT c.connoinherit
     AND pg_get_expr(c.conbin,c.conrelid)=$expected$((NOT manual_offer_permanent) OR ((NOT (source IS DISTINCT FROM 'manual_admin'::text)) AND (NOT (billing_cycle IS DISTINCT FROM 'manual'::text)) AND (renews_at IS NULL) AND (((status = ANY (ARRAY['active'::text, 'suspended'::text])) AND (ends_at IS NULL)) OR ((status = 'cancelled'::text) AND (ends_at IS NOT NULL)))))$expected$
 ) THEN RAISE EXCEPTION 'ADM18_PERMANENT_CONSTRAINT_DRIFT'; END IF;
END
$marker$;

CREATE FUNCTION p6one_verified_tenant_admin.assign_manual_licence(p_organization_id uuid, p_plan_version_id uuid, p_billing_cycle text, p_status text, p_starts_at timestamp with time zone, p_renews_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text, p_permanent_offered boolean, p_expected_subscription_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY INVOKER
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
     OR (p_permanent_offered AND (p_status<>'active' OR p_ends_at IS NOT NULL))
     OR (NOT p_permanent_offered AND (p_ends_at IS NULL OR NOT isfinite(p_ends_at) OR p_ends_at <= v_now))
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_WINDOW_INVALID' USING ERRCODE='22023'; END IF;

  PERFORM FROM public.organizations WHERE id=p_organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FOUNDER_DEMO_AAL2_REQUIRED' USING ERRCODE='42501'; END IF;

  SELECT * INTO v_previous FROM public.platform_subscriptions
  WHERE organization_id=p_organization_id AND is_current FOR UPDATE;
  IF FOUND AND (v_previous.source IS DISTINCT FROM 'manual_admin'
                OR v_previous.billing_cycle IS DISTINCT FROM 'manual')
  THEN RAISE EXCEPTION 'PROVIDER_SUBSCRIPTION_PROTECTED' USING ERRCODE='42501'; END IF;

  IF p_permanent_offered AND v_previous.id IS NOT NULL AND (
    v_previous.renews_at IS NOT NULL OR (v_previous.ends_at IS NULL AND NOT v_previous.manual_offer_permanent)
  ) THEN RAISE EXCEPTION 'MANUAL_LICENCE_HISTORY_PROTECTED' USING ERRCODE='42501'; END IF;

  SELECT p.code,v.included_seats INTO v_plan_code,v_seats
  FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id
  WHERE v.id=p_plan_version_id AND p.status='active'
    AND v.effective_from <= v_now AND (v.effective_to IS NULL OR v.effective_to > v_now)
  FOR SHARE OF p,v;
  IF NOT FOUND THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE' USING ERRCODE='22023'; END IF;

  IF (v_plan_code LIKE 'qa-manual-pilot-%' AND p_status IS DISTINCT FROM 'trialing')
     OR ((v_plan_code LIKE 'qa-manual-offered-%' OR v_plan_code LIKE 'qa-manual-partner-%')
         AND p_status IS DISTINCT FROM 'active')
     OR (p_permanent_offered AND v_plan_code LIKE 'qa-manual-%')
  THEN RAISE EXCEPTION 'CUSTOM_LICENCE_INVALID' USING ERRCODE='22023'; END IF;

  IF v_previous.id IS NOT NULL
     AND v_previous.plan_version_id=p_plan_version_id AND v_previous.status=p_status
     AND (p_starts_at IS NULL OR v_previous.starts_at=p_starts_at)
     AND v_previous.renews_at IS NULL AND v_previous.ends_at IS NOT DISTINCT FROM p_ends_at
     AND v_previous.manual_offer_permanent=p_permanent_offered
     AND (NOT p_permanent_offered OR (
       v_previous.id IS NOT DISTINCT FROM p_expected_subscription_id OR EXISTS (
         SELECT FROM public.authorization_audit_logs a
         WHERE a.organization_id=p_organization_id AND a.resource_id=v_previous.id
           AND a.module_key='administration' AND a.action_key='subscription_assigned'
           AND a.resource_type='platform_subscription' AND a.decision='allow' AND a.decision_source='platform_superadmin'
           AND a.metadata->>'manual_offer_duration'='permanent'
           AND a.metadata->'previous_subscription_id'=coalesce(to_jsonb(p_expected_subscription_id),'null'::jsonb)
       )
     ))
     AND v_previous.reason=v_reason
  THEN
    v_subscription_id := v_previous.id;
  ELSE
    IF p_permanent_offered AND v_previous.id IS DISTINCT FROM p_expected_subscription_id
    THEN RAISE EXCEPTION 'MANUAL_LICENCE_STALE' USING ERRCODE='40001'; END IF;

    UPDATE public.platform_subscriptions SET is_current=false,updated_at=v_now WHERE id=v_previous.id;

    INSERT INTO public.platform_subscriptions(
      organization_id,plan_version_id,billing_cycle,status,starts_at,ends_at,is_current,source,reason,created_by,manual_offer_permanent
    ) VALUES (
      p_organization_id,p_plan_version_id,'manual',p_status,v_start,p_ends_at,true,'manual_admin',v_reason,v_actor,p_permanent_offered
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
        || CASE WHEN p_permanent_offered THEN '{"manual_offer_duration":"permanent","manual_offer_kind":"offered"}'::jsonb ELSE '{}'::jsonb END
    );
  END IF;

  RETURN jsonb_build_object('subscription_id',v_subscription_id,'organization_id',p_organization_id,
    'plan_key',v_plan_code,'seats_limit',v_seats,'status',p_status)
    || CASE WHEN p_permanent_offered THEN jsonb_build_object('manual_offer_duration','permanent','ends_at',NULL,'plan_version_id',p_plan_version_id)
             ELSE '{}'::jsonb END;
END
$function$;

CREATE OR REPLACE FUNCTION public.assign_platform_subscription(p_organization_id uuid, p_plan_version_id uuid, p_billing_cycle text, p_status text, p_starts_at timestamp with time zone, p_renews_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT p6one_verified_tenant_admin.assign_manual_licence($1,$2,$3,$4,$5,$6,$7,$8,false,NULL)
$function$;

CREATE FUNCTION public.assign_platform_subscription(p_organization_id uuid, p_plan_version_id uuid, p_billing_cycle text, p_status text, p_starts_at timestamp with time zone, p_renews_at timestamp with time zone, p_ends_at timestamp with time zone, p_reason text, p_permanent_offered boolean, p_expected_subscription_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
BEGIN
  IF p_permanent_offered IS DISTINCT FROM true
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_WINDOW_INVALID' USING ERRCODE='22023'; END IF;
  RETURN p6one_verified_tenant_admin.assign_manual_licence($1,$2,$3,$4,$5,$6,$7,$8,true,$10);
END
$function$;

CREATE FUNCTION public.p6_admin_manual_subscription_targets(p_permanent_offered boolean)
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
 SET row_security TO 'off'
AS $function$
  SELECT ARRAY(
    SELECT o.id FROM public.organizations o
    WHERE (o.slug IN ('orion-freelance','nexa-conseil','asteria-industries')
            OR (o.slug LIKE 'qa-%' AND o.type='company'))
      AND p_permanent_offered IS TRUE AND p6one_verified_tenant_admin.manual_licence_allowed(o.id)
      AND NOT EXISTS (
        SELECT FROM public.platform_subscriptions s WHERE s.organization_id=o.id AND s.is_current
          AND (s.source IS DISTINCT FROM 'manual_admin' OR s.billing_cycle IS DISTINCT FROM 'manual'
            OR s.renews_at IS NOT NULL OR (s.ends_at IS NULL AND NOT s.manual_offer_permanent))
      )
    ORDER BY o.id
  )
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
      AND ((s.ends_at>s.starts_at AND isfinite(s.ends_at))
        OR (s.manual_offer_permanent AND s.ends_at IS NULL AND s.status IN ('active','suspended')))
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
     OR (CASE WHEN v_end IS NULL THEN NOT v_previous.manual_offer_permanent
              ELSE NOT isfinite(v_end) OR v_end <= v_previous.starts_at END)
     OR v_previous.status IS NULL OR v_previous.status NOT IN ('active','trialing','suspended')
     OR (p_action <> 'revoke' AND v_end <= v_now)
  THEN RAISE EXCEPTION 'MANUAL_LICENCE_STATE_INVALID' USING ERRCODE='22023'; END IF;

  CASE p_action
  WHEN 'extend' THEN
    IF v_previous.manual_offer_permanent OR v_previous.status NOT IN ('active','trialing') OR NOT isfinite(p_ends_at) OR p_ends_at <= v_end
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
     AND prior.manual_offer_permanent=v_previous.manual_offer_permanent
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
    organization_id,plan_version_id,billing_cycle,status,starts_at,ends_at,is_current,source,reason,created_by,manual_offer_permanent
  ) VALUES (
    v_previous.organization_id,v_previous.plan_version_id,'manual',v_status,v_previous.starts_at,v_end,
    true,'manual_admin',v_reason,v_actor,v_previous.manual_offer_permanent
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
      || CASE WHEN v_previous.manual_offer_permanent THEN '{"manual_offer_duration":"permanent","manual_offer_kind":"offered"}'::jsonb ELSE '{}'::jsonb END
  );

  RETURN jsonb_build_object('subscription_id',v_id,'organization_id',v_previous.organization_id,
    'plan_version_id',v_previous.plan_version_id,'status',v_status,'ends_at',v_end);
END
$function$;
REVOKE ALL ON FUNCTION p6one_verified_tenant_admin.assign_manual_licence(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid),
 public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid),public.p6_admin_manual_subscription_targets(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text,boolean,uuid),public.p6_admin_manual_subscription_targets(boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
