-- ONEPILOT Admin SaaS Control Plane V1
-- Additive plan/version/subscription and privacy foundations. No destructive DDL.
BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive','archived')),
  featured boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 100,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  archived_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.platform_plan_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.platform_plans(id),
  version integer NOT NULL CHECK (version >= 1),
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  price_monthly numeric(12,2) CHECK (price_monthly IS NULL OR price_monthly >= 0),
  price_annual numeric(12,2) CHECK (price_annual IS NULL OR price_annual >= 0),
  included_seats integer NOT NULL CHECK (included_seats >= 1),
  trial_days integer NOT NULL DEFAULT 0 CHECK (trial_days BETWEEN 0 AND 365),
  entitlements jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(entitlements) = 'array'),
  quotas jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(quotas) = 'object'),
  effective_from timestamptz NOT NULL DEFAULT statement_timestamp(),
  effective_to timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (plan_id, version)
);

CREATE TABLE IF NOT EXISTS public.platform_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  plan_version_id uuid NOT NULL REFERENCES public.platform_plan_versions(id),
  billing_cycle text NOT NULL DEFAULT 'manual' CHECK (billing_cycle IN ('monthly','annual','manual')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('trialing','active','past_due','suspended','cancel_at_period_end','cancelled','expired')),
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  renews_at timestamptz,
  ends_at timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  is_current boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'manual_admin' CHECK (source IN ('manual_admin','migration','stripe_future')),
  reason text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

ALTER TABLE public.organization_admin_capacity
  ADD COLUMN IF NOT EXISTS plan_version_id uuid REFERENCES public.platform_plan_versions(id),
  ADD COLUMN IF NOT EXISTS billing_cycle text CHECK (billing_cycle IS NULL OR billing_cycle IN ('monthly','annual','manual')),
  ADD COLUMN IF NOT EXISTS price_reference text,
  ADD COLUMN IF NOT EXISTS current_period_end timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS platform_subscriptions_one_current_per_org
  ON public.platform_subscriptions(organization_id) WHERE is_current;
CREATE INDEX IF NOT EXISTS platform_plan_versions_plan_idx ON public.platform_plan_versions(plan_id, version DESC);
CREATE INDEX IF NOT EXISTS platform_subscriptions_plan_idx ON public.platform_subscriptions(plan_version_id);

CREATE TABLE IF NOT EXISTS public.account_privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  request_type text NOT NULL CHECK (request_type IN ('export','rectification','erasure','anonymization')),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','in_review','approved','rejected','completed','cancelled')),
  reason text NOT NULL,
  handled_by uuid REFERENCES auth.users(id),
  handled_at timestamptz,
  resolution text,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX IF NOT EXISTS account_privacy_requests_user_idx ON public.account_privacy_requests(organization_id,user_id,created_at DESC);

ALTER TABLE public.platform_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_plan_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.account_privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_privacy_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_plans_select ON public.platform_plans;
CREATE POLICY platform_plans_select ON public.platform_plans FOR SELECT TO authenticated
  USING (status = 'active' OR public.is_platform_superadmin());
DROP POLICY IF EXISTS platform_plan_versions_select ON public.platform_plan_versions;
CREATE POLICY platform_plan_versions_select ON public.platform_plan_versions FOR SELECT TO authenticated
  USING (public.is_platform_superadmin() OR EXISTS (
    SELECT 1 FROM public.platform_plans p WHERE p.id=plan_id AND p.status='active'
  ));
DROP POLICY IF EXISTS platform_subscriptions_select ON public.platform_subscriptions;
CREATE POLICY platform_subscriptions_select ON public.platform_subscriptions FOR SELECT TO authenticated
  USING (public.is_platform_superadmin() OR public.has_organization_role(organization_id, ARRAY['owner','admin']));
DROP POLICY IF EXISTS account_privacy_requests_select ON public.account_privacy_requests;
CREATE POLICY account_privacy_requests_select ON public.account_privacy_requests FOR SELECT TO authenticated
  USING (user_id=auth.uid() OR public.is_platform_superadmin() OR public.has_organization_role(organization_id, ARRAY['owner','admin']));

REVOKE ALL ON public.platform_plans, public.platform_plan_versions, public.platform_subscriptions, public.account_privacy_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.platform_plans, public.platform_plan_versions TO authenticated;
GRANT SELECT ON public.platform_subscriptions, public.account_privacy_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.manage_platform_plan(
  p_plan_id uuid,
  p_code text,
  p_name text,
  p_description text,
  p_status text,
  p_currency text,
  p_price_monthly numeric,
  p_price_annual numeric,
  p_included_seats integer,
  p_trial_days integer,
  p_entitlements jsonb,
  p_quotas jsonb,
  p_featured boolean,
  p_display_order integer,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $$
DECLARE actor uuid := auth.uid(); v_plan_id uuid; next_version integer; v_version_id uuid;
BEGIN
  IF actor IS NULL OR NOT public.is_platform_superadmin() THEN RAISE EXCEPTION 'PLATFORM_FOUNDER_REQUIRED'; END IF;
  IF length(btrim(COALESCE(p_reason,''))) < 12 THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF p_status NOT IN ('draft','active','inactive','archived') THEN RAISE EXCEPTION 'PLAN_STATUS_INVALID'; END IF;
  IF p_included_seats IS NULL OR p_included_seats < 1 THEN RAISE EXCEPTION 'SEAT_LIMIT_INVALID'; END IF;
  IF p_plan_id IS NULL THEN
    INSERT INTO public.platform_plans(code,name,description,status,featured,display_order,created_by,archived_at)
    VALUES(lower(btrim(p_code)),btrim(p_name),NULLIF(btrim(p_description),''),p_status,COALESCE(p_featured,false),COALESCE(p_display_order,100),actor,CASE WHEN p_status='archived' THEN statement_timestamp() END)
    RETURNING id INTO v_plan_id;
    next_version := 1;
  ELSE
    SELECT pp.id INTO v_plan_id FROM public.platform_plans AS pp WHERE pp.id=p_plan_id FOR UPDATE;
    IF v_plan_id IS NULL THEN RAISE EXCEPTION 'PLAN_NOT_FOUND'; END IF;
    UPDATE public.platform_plans SET name=btrim(p_name),description=NULLIF(btrim(p_description),''),status=p_status,
      featured=COALESCE(p_featured,false),display_order=COALESCE(p_display_order,100),updated_at=statement_timestamp(),
      archived_at=CASE WHEN p_status='archived' THEN COALESCE(archived_at,statement_timestamp()) ELSE NULL END
    WHERE id=v_plan_id;
    SELECT COALESCE(max(ppv.version),0)+1 INTO next_version FROM public.platform_plan_versions AS ppv WHERE ppv.plan_id=p_plan_id;
    UPDATE public.platform_plan_versions AS ppv SET effective_to=statement_timestamp() WHERE ppv.plan_id=p_plan_id AND ppv.effective_to IS NULL;
  END IF;
  INSERT INTO public.platform_plan_versions(plan_id,version,currency,price_monthly,price_annual,included_seats,trial_days,entitlements,quotas,created_by)
  VALUES(v_plan_id,next_version,upper(btrim(COALESCE(p_currency,'EUR'))),p_price_monthly,p_price_annual,p_included_seats,COALESCE(p_trial_days,0),COALESCE(p_entitlements,'[]'::jsonb),COALESCE(p_quotas,'{}'::jsonb),actor)
  RETURNING id INTO v_version_id;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,NULL,'administration','platform_plan_version_created','platform_plan',v_plan_id,'allow','platform_superadmin',p_reason,jsonb_build_object('version_id',v_version_id,'version',next_version,'status',p_status));
  RETURN jsonb_build_object('plan_id',v_plan_id,'version_id',v_version_id,'version',next_version,'status',p_status);
END $$;

CREATE OR REPLACE FUNCTION public.assign_platform_subscription(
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
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $$
DECLARE actor uuid := auth.uid(); sub_id uuid; plan_code text; seat_limit integer; billing_state text;
BEGIN
  IF actor IS NULL OR NOT public.is_platform_superadmin() THEN RAISE EXCEPTION 'PLATFORM_FOUNDER_REQUIRED'; END IF;
  IF length(btrim(COALESCE(p_reason,''))) < 12 THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF p_billing_cycle NOT IN ('monthly','annual','manual') THEN RAISE EXCEPTION 'BILLING_CYCLE_INVALID'; END IF;
  IF p_status NOT IN ('trialing','active','past_due','suspended','cancel_at_period_end','cancelled','expired') THEN RAISE EXCEPTION 'SUBSCRIPTION_STATUS_INVALID'; END IF;
  PERFORM 1 FROM public.organizations WHERE id=p_organization_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORGANIZATION_NOT_FOUND'; END IF;
  SELECT p.code,v.included_seats INTO plan_code,seat_limit FROM public.platform_plan_versions v JOIN public.platform_plans p ON p.id=v.plan_id WHERE v.id=p_plan_version_id AND p.status IN ('active','inactive');
  IF plan_code IS NULL THEN RAISE EXCEPTION 'PLAN_VERSION_NOT_ASSIGNABLE'; END IF;
  UPDATE public.platform_subscriptions SET is_current=false,updated_at=statement_timestamp() WHERE organization_id=p_organization_id AND is_current;
  INSERT INTO public.platform_subscriptions(organization_id,plan_version_id,billing_cycle,status,starts_at,renews_at,ends_at,cancel_at_period_end,is_current,reason,created_by)
  VALUES(p_organization_id,p_plan_version_id,p_billing_cycle,p_status,COALESCE(p_starts_at,statement_timestamp()),p_renews_at,p_ends_at,p_status='cancel_at_period_end',true,p_reason,actor)
  RETURNING id INTO sub_id;
  billing_state := CASE p_status WHEN 'trialing' THEN 'trial' WHEN 'cancel_at_period_end' THEN 'active' ELSE p_status END;
  INSERT INTO public.organization_admin_capacity(organization_id,plan_key,plan_version_id,billing_cycle,billing_status,seats_limit,subscription_starts_at,subscription_ends_at,current_period_end,updated_at,updated_by)
  VALUES(p_organization_id,plan_code,p_plan_version_id,p_billing_cycle,billing_state,seat_limit,COALESCE(p_starts_at,statement_timestamp()),p_ends_at,p_renews_at,statement_timestamp(),actor)
  ON CONFLICT (organization_id) DO UPDATE SET plan_key=excluded.plan_key,plan_version_id=excluded.plan_version_id,billing_cycle=excluded.billing_cycle,
    billing_status=excluded.billing_status,seats_limit=excluded.seats_limit,subscription_starts_at=excluded.subscription_starts_at,
    subscription_ends_at=excluded.subscription_ends_at,current_period_end=excluded.current_period_end,updated_at=excluded.updated_at,updated_by=excluded.updated_by;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,p_organization_id,'administration','subscription_assigned','platform_subscription',sub_id,'allow','platform_superadmin',p_reason,jsonb_build_object('plan_version_id',p_plan_version_id,'billing_cycle',p_billing_cycle,'status',p_status,'seats_limit',seat_limit));
  RETURN jsonb_build_object('subscription_id',sub_id,'organization_id',p_organization_id,'plan_key',plan_code,'seats_limit',seat_limit,'status',p_status);
END $$;

CREATE OR REPLACE FUNCTION public.submit_account_privacy_request(p_organization_id uuid,p_request_type text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $$
DECLARE actor uuid:=auth.uid(); request_id uuid;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_request_type NOT IN ('export','rectification','erasure','anonymization') THEN RAISE EXCEPTION 'PRIVACY_REQUEST_INVALID'; END IF;
  IF length(btrim(COALESCE(p_reason,''))) < 8 THEN RAISE EXCEPTION 'REASON_REQUIRED'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_organization_id AND m.user_id=actor AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL) THEN RAISE EXCEPTION 'ACTIVE_MEMBERSHIP_REQUIRED'; END IF;
  INSERT INTO public.account_privacy_requests(organization_id,user_id,request_type,reason) VALUES(p_organization_id,actor,p_request_type,btrim(p_reason)) RETURNING id INTO request_id;
  INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
  VALUES(actor,p_organization_id,'account','privacy_request_submitted','privacy_request',request_id,'allow','self_service',p_reason,jsonb_build_object('request_type',p_request_type));
  RETURN jsonb_build_object('request_id',request_id,'status','submitted','request_type',p_request_type);
END $$;

REVOKE ALL ON FUNCTION public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.submit_account_privacy_request(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.manage_platform_plan(uuid,text,text,text,text,text,numeric,numeric,integer,integer,jsonb,jsonb,boolean,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_platform_subscription(uuid,uuid,text,text,timestamptz,timestamptz,timestamptz,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_account_privacy_request(uuid,text,text) TO authenticated;

COMMENT ON TABLE public.platform_plans IS 'Founder-managed SaaS plan catalog; pricing history lives in immutable versions.';
COMMENT ON TABLE public.platform_plan_versions IS 'Versioned plan pricing, seats, entitlements and quotas.';
COMMENT ON TABLE public.platform_subscriptions IS 'Tenant subscription lifecycle independent from future payment provider.';
COMMENT ON TABLE public.account_privacy_requests IS 'Non-destructive privacy request workflow and audit foundation.';

COMMIT;
