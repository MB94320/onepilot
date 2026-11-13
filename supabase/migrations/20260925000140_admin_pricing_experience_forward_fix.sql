BEGIN;

-- Product-acceptance forward fix: make the canonical catalogue useful without
-- overwriting historical subscriptions. Existing subscriptions keep their
-- referenced version until an explicit plan change.
DO $catalog$
DECLARE
  actor uuid;
  plan_row record;
  v_plan_id uuid;
  current_version public.platform_plan_versions%ROWTYPE;
  previous_plan_state jsonb;
  next_version integer;
  new_version_id uuid;
BEGIN
  SELECT user_id INTO actor
  FROM public.platform_superadmins
  WHERE status = 'active'
    AND suspended_at IS NULL
    AND revoked_at IS NULL
    AND starts_at <= statement_timestamp()
    AND (ends_at IS NULL OR ends_at > statement_timestamp())
  ORDER BY starts_at
  LIMIT 1;

  IF actor IS NULL THEN
    RAISE EXCEPTION 'ACTIVE_PLATFORM_FOUNDER_REQUIRED_FOR_PRICING_FORWARD_FIX';
  END IF;

  FOR plan_row IN
    SELECT * FROM (VALUES
      (
        'solo', 'Solo',
        'Pour les indépendants et très petites structures qui pilotent l''essentiel sans complexité.',
        14.90::numeric, 149.00::numeric, 1, true, false, 10,
        '["module:commerce","module:projects","module:hr","module:workspace","module:pilotage","scope:commerce.overview","scope:commerce.prospects","scope:commerce.clients","scope:projects.overview","scope:projects.actions","scope:hr.time","scope:workspace.library","scope:pilotage.dashboard","permission:view","permission:edit","permission:export"]'::jsonb,
        '["Pilotage personnel sans complexité","Gestion de projets et actions","Temps, activités et documents","Tableaux de bord essentiels et exports de base"]'::jsonb
      ),
      (
        'pro', 'Pro',
        'L''offre équilibrée pour les petites équipes et PME qui pilotent plusieurs activités.',
        24.90::numeric, 249.00::numeric, 5, true, true, 20,
        '["module:commerce","module:projects","module:hr","module:quality","module:finance","module:workspace","module:pilotage","scope:commerce.overview","scope:commerce.prospects","scope:commerce.clients","scope:commerce.opportunities","scope:commerce.presales","scope:projects.overview","scope:projects.portfolio","scope:projects.actions","scope:projects.reporting","scope:hr.resources","scope:hr.time","scope:quality.actions","scope:quality.risks","scope:finance.overview","scope:finance.margins","scope:workspace.library","scope:workspace.shares","scope:pilotage.dashboard","scope:pilotage.reports","permission:view","permission:create","permission:edit","permission:export","permission:share"]'::jsonb,
        '["Tout Solo, avec collaboration et multi-projets","Commerce, CRM et avant-vente","Ressources, qualité et finance projet","Rapports avancés, documents et partage"]'::jsonb
      ),
      (
        'business-360', 'Business 360',
        'Pour les organisations qui ont besoin d''un pilotage transverse avancé et d''une gouvernance renforcée.',
        39.90::numeric, 399.00::numeric, 15, true, false, 30,
        '["module:commerce","module:projects","module:hr","module:quality","module:finance","module:workspace","module:pilotage","scope:commerce.overview","scope:commerce.opportunities","scope:commerce.forecasts","scope:projects.portfolio","scope:projects.staffing","scope:projects.performance","scope:projects.reporting","scope:hr.resources","scope:hr.staffing","scope:hr.time","scope:hr.skills","scope:quality.audits","scope:quality.non_conformities","scope:quality.risks","scope:finance.overview","scope:finance.margins","scope:finance.cash","scope:workspace.library","scope:workspace.processes","scope:workspace.shares","scope:pilotage.dashboard","scope:pilotage.objectives","scope:pilotage.reports","permission:view","permission:create","permission:edit","permission:validate","permission:export","permission:share"]'::jsonb,
        '["Tout Pro, avec gestion d’équipes et pilotage transverse","Rôles, permissions et gouvernance renforcés","Flux de travail partagés et administration de l’organisation","Reporting exécutif et fonctions multi-utilisateurs"]'::jsonb
      ),
      (
        'enterprise', 'Enterprise',
        'Pour les ETI et grands comptes avec des besoins spécifiques de configuration, gouvernance et accompagnement.',
        NULL::numeric, NULL::numeric, 25, false, false, 40,
        '["module:commerce","module:projects","module:hr","module:quality","module:finance","module:workspace","module:pilotage","module:administration","scope:commerce.overview","scope:commerce.forecasts","scope:projects.portfolio","scope:projects.staffing","scope:projects.performance","scope:projects.reporting","scope:hr.architecture","scope:hr.resources","scope:hr.staffing","scope:hr.skills","scope:quality.audits","scope:quality.non_conformities","scope:quality.risks","scope:finance.overview","scope:finance.margins","scope:finance.cash","scope:workspace.library","scope:workspace.processes","scope:workspace.automations","scope:pilotage.dashboard","scope:pilotage.objectives","scope:pilotage.reports","scope:administration.overview","scope:administration.security","permission:view","permission:create","permission:edit","permission:validate","permission:export","permission:share","permission:admin"]'::jsonb,
        '["Business 360 adapté au contexte de l’organisation","Configuration, intégrations et options selon étude","Gouvernance, sécurité et audit renforcés","Accompagnement adapté aux besoins spécifiques"]'::jsonb
      )
    ) AS catalog(
      code, name, description, price_monthly, price_annual, included_seats,
      self_service_enabled, featured, display_order, entitlements, benefits
    )
  LOOP
    SELECT id INTO v_plan_id
    FROM public.platform_plans
    WHERE code = plan_row.code
    FOR UPDATE;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'COMMERCIAL_PLAN_MISSING:%', plan_row.code;
    END IF;

    SELECT jsonb_build_object(
      'name', name,
      'description', description,
      'status', status,
      'featured', featured,
      'display_order', display_order,
      'is_public', is_public,
      'is_qa_only', is_qa_only,
      'self_service_enabled', self_service_enabled,
      'quote_only', quote_only,
      'archived_at', archived_at
    ) INTO previous_plan_state
    FROM public.platform_plans
    WHERE id = v_plan_id;

    UPDATE public.platform_plans
    SET name = plan_row.name,
        description = plan_row.description,
        status = 'active',
        featured = plan_row.featured,
        display_order = plan_row.display_order,
        is_public = true,
        is_qa_only = false,
        self_service_enabled = plan_row.self_service_enabled,
        quote_only = plan_row.code = 'enterprise',
        archived_at = NULL,
        updated_at = statement_timestamp()
    WHERE id = v_plan_id;

    SELECT * INTO current_version
    FROM public.platform_plan_versions
    WHERE platform_plan_versions.plan_id = v_plan_id
      AND effective_to IS NULL
    FOR UPDATE;

    IF current_version.id IS NULL
       OR current_version.currency IS DISTINCT FROM 'EUR'
       OR current_version.price_monthly IS DISTINCT FROM plan_row.price_monthly
       OR current_version.price_annual IS DISTINCT FROM plan_row.price_annual
       OR current_version.included_seats IS DISTINCT FROM plan_row.included_seats
       OR current_version.trial_days IS DISTINCT FROM 15
       OR current_version.entitlements IS DISTINCT FROM plan_row.entitlements
       OR current_version.quotas IS DISTINCT FROM '{}'::jsonb
       OR current_version.benefits IS DISTINCT FROM plan_row.benefits
    THEN
      SELECT COALESCE(max(version), 0) + 1 INTO next_version
      FROM public.platform_plan_versions
      WHERE platform_plan_versions.plan_id = v_plan_id;

      UPDATE public.platform_plan_versions
      SET effective_to = statement_timestamp()
      WHERE platform_plan_versions.plan_id = v_plan_id
        AND effective_to IS NULL;

      INSERT INTO public.platform_plan_versions(
        plan_id, version, currency, price_monthly, price_annual,
        included_seats, trial_days, entitlements, quotas, benefits, created_by
      ) VALUES (
        v_plan_id, next_version, 'EUR', plan_row.price_monthly,
        plan_row.price_annual, plan_row.included_seats, 15,
        plan_row.entitlements, '{}'::jsonb, plan_row.benefits, actor
      )
      RETURNING id INTO new_version_id;

      INSERT INTO public.authorization_audit_logs(
        user_id, organization_id, module_key, action_key, resource_type,
        resource_id, decision, decision_source, reason, metadata
      ) VALUES (
        actor, NULL, 'administration', 'platform_plan_version_created',
        'platform_plan', v_plan_id, 'allow', 'platform_superadmin',
        'Alignement final Pricing Admin V1 : positionnement, bénéfices et entitlements canoniques',
        jsonb_build_object(
          'version_id', new_version_id,
          'previous_version_id', current_version.id,
          'previous_plan_state', previous_plan_state,
          'rollout_key', '20260925000140',
          'version', next_version,
          'plan_code', plan_row.code,
          'featured', plan_row.featured,
          'price_monthly', plan_row.price_monthly,
          'trial_days', 15
        )
      );
    END IF;
  END LOOP;
END
$catalog$;

-- OnePilot Demo is already on Business 360. Move only that current
-- Business 360 subscription to the newly versioned canonical offer so every
-- surface reads the same price, seats and entitlement set. The previous
-- subscription row remains historical; an explicit plan change made before
-- this migration is never overwritten.
DO $demo_subscription_version$
DECLARE
  actor uuid;
  demo_org uuid;
  demo_org_count bigint;
  current_sub public.platform_subscriptions%ROWTYPE;
  current_plan_code text;
  target_version_id uuid;
  target_seats integer;
  migrated_subscription_id uuid;
BEGIN
  SELECT user_id INTO actor
  FROM public.platform_superadmins
  WHERE status = 'active'
    AND suspended_at IS NULL
    AND revoked_at IS NULL
    AND starts_at <= statement_timestamp()
    AND (ends_at IS NULL OR ends_at > statement_timestamp())
  ORDER BY starts_at
  LIMIT 1;

  SELECT count(*) INTO demo_org_count
  FROM public.organizations
  WHERE name = 'OnePilot Demo';

  IF demo_org_count > 1 THEN
    RAISE EXCEPTION 'ONEPILOT_DEMO_TENANT_AMBIGUOUS';
  END IF;

  IF demo_org_count = 1 THEN
    SELECT id INTO demo_org
    FROM public.organizations
    WHERE name = 'OnePilot Demo';

    SELECT * INTO current_sub
    FROM public.platform_subscriptions
    WHERE organization_id = demo_org AND is_current
    FOR UPDATE;

    IF current_sub.id IS NOT NULL THEN
      SELECT p.code INTO current_plan_code
      FROM public.platform_plan_versions v
      JOIN public.platform_plans p ON p.id = v.plan_id
      WHERE v.id = current_sub.plan_version_id;

      SELECT v.id, v.included_seats INTO target_version_id, target_seats
      FROM public.platform_plan_versions v
      JOIN public.platform_plans p ON p.id = v.plan_id
      WHERE p.code = 'business-360' AND v.effective_to IS NULL;

      IF current_plan_code = 'business-360'
         AND target_version_id IS NOT NULL
         AND current_sub.plan_version_id IS DISTINCT FROM target_version_id
      THEN
        UPDATE public.platform_subscriptions
        SET is_current = false, updated_at = statement_timestamp()
        WHERE id = current_sub.id;

        INSERT INTO public.platform_subscriptions(
          organization_id, plan_version_id, billing_cycle, status, starts_at,
          renews_at, ends_at, cancel_at_period_end, is_current, source, reason,
          created_by
        ) VALUES (
          demo_org, target_version_id, current_sub.billing_cycle,
          current_sub.status, current_sub.starts_at, current_sub.renews_at,
          current_sub.ends_at, current_sub.cancel_at_period_end, true,
          current_sub.source,
          'Migration explicite vers la version canonique Business 360 Admin V1',
          actor
        )
        RETURNING id INTO migrated_subscription_id;

        UPDATE public.organization_admin_capacity
        SET plan_key = 'business-360',
            plan_version_id = target_version_id,
            billing_cycle = current_sub.billing_cycle,
            billing_status = CASE
              WHEN current_sub.status = 'cancel_at_period_end' THEN 'active'
              WHEN current_sub.status = 'trialing' THEN 'trial'
              ELSE current_sub.status
            END,
            seats_limit = target_seats,
            subscription_starts_at = current_sub.starts_at,
            subscription_ends_at = current_sub.ends_at,
            current_period_end = current_sub.renews_at,
            updated_at = statement_timestamp(),
            updated_by = actor
        WHERE organization_id = demo_org;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'ONEPILOT_DEMO_CAPACITY_REQUIRED';
        END IF;

        INSERT INTO public.authorization_audit_logs(
          user_id, organization_id, module_key, action_key, resource_type,
          resource_id, decision, decision_source, reason, metadata
        ) VALUES (
          actor, demo_org, 'administration',
          'subscription_plan_version_migrated', 'platform_subscription',
          migrated_subscription_id, 'allow', 'platform_superadmin',
          'Migration explicite vers la version canonique Business 360 Admin V1',
          jsonb_build_object(
            'previous_subscription_id', current_sub.id,
            'previous_plan_version_id', current_sub.plan_version_id,
            'plan_version_id', target_version_id,
            'rollout_key', '20260925000140',
            'plan_code', 'business-360',
            'billing_cycle', current_sub.billing_cycle,
            'status', current_sub.status,
            'seats_limit', target_seats
          )
        );
      END IF;
    END IF;
  END IF;
END
$demo_subscription_version$;

-- One canonical tenant subscription projection for Profile, the user menu,
-- Founder subscriptions and Control Plane. The current subscription is the
-- authority; organization_admin_capacity remains only its transactional seat
-- projection and never supplies a legacy plan fallback.
CREATE OR REPLACE FUNCTION public.get_account_subscription_summary(p_organization_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, auth
SET row_security = off
AS $function$
DECLARE
  actor uuid := auth.uid();
  result jsonb;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.is_platform_superadmin() AND NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id=p_organization_id AND m.user_id=actor AND m.status='active'
      AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
  ) THEN
    RAISE EXCEPTION 'ACTIVE_MEMBERSHIP_REQUIRED' USING ERRCODE='42501';
  END IF;

  SELECT jsonb_build_object(
    'tenant_id',p_organization_id,
    'organization_id',p_organization_id,
    'subscription_id',s.id,
    'plan_id',p.id,
    'plan_version_id',v.id,
    'plan_code',p.code,
    'plan_key',p.code,
    'plan_name',p.name,
    'plan_status',p.status,
    'plan_version',v.version,
    'status',COALESCE(s.status,'not_configured'),
    'billing_status',COALESCE(s.status,'not_configured'),
    'billing_cycle',s.billing_cycle,
    'currency',v.currency,
    'price_monthly',v.price_monthly,
    'price_annual',v.price_annual,
    'seats_limit',c.seats_limit,
    'seats_used',(SELECT count(DISTINCT m.user_id) FROM public.organization_members m WHERE m.organization_id=p_organization_id AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())),
    'seats_reserved',(SELECT count(DISTINCT lower(i.email)) FROM public.admin_user_invitations i WHERE i.organization_id=p_organization_id AND i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp() AND NOT EXISTS (SELECT 1 FROM public.organization_members m JOIN auth.users u ON u.id=m.user_id WHERE m.organization_id=i.organization_id AND lower(u.email)=lower(i.email) AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL)),
    'seats_available',CASE WHEN c.seats_limit IS NULL THEN NULL ELSE GREATEST(c.seats_limit
      -(SELECT count(DISTINCT m.user_id) FROM public.organization_members m WHERE m.organization_id=p_organization_id AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp() AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp()))
      -(SELECT count(DISTINCT lower(i.email)) FROM public.admin_user_invitations i WHERE i.organization_id=p_organization_id AND i.status IN ('pending','sent') AND i.revoked_at IS NULL AND i.expires_at>statement_timestamp() AND NOT EXISTS (SELECT 1 FROM public.organization_members m JOIN auth.users u ON u.id=m.user_id WHERE m.organization_id=i.organization_id AND lower(u.email)=lower(i.email) AND m.status='active' AND m.suspended_at IS NULL AND m.revoked_at IS NULL)),0) END,
    'current_period_start',s.starts_at,
    'current_period_end',COALESCE(s.renews_at,s.ends_at),
    'trial_start',CASE WHEN s.status='trialing' THEN s.starts_at END,
    'trial_end',CASE WHEN s.status='trialing' THEN COALESCE(s.renews_at,s.ends_at) END,
    'activated_at',s.starts_at,
    'expires_at',s.ends_at,
    'entitlement_set',COALESCE(v.entitlements,'[]'::jsonb),
    'modules',COALESCE(v.entitlements,'[]'::jsonb),
    'quotas',COALESCE(v.quotas,'{}'::jsonb),
    'provider',COALESCE(s.source,'not_connected'),
    'billing_source',COALESCE(s.source,'not_connected'),
    'provider_subscription_id',NULL
  ) INTO result
  FROM public.organizations o
  LEFT JOIN public.platform_subscriptions s ON s.organization_id=o.id AND s.is_current
  LEFT JOIN public.platform_plan_versions v ON v.id=s.plan_version_id
  LEFT JOIN public.platform_plans p ON p.id=v.plan_id
  LEFT JOIN public.organization_admin_capacity c ON c.organization_id=o.id
  WHERE o.id=p_organization_id;

  RETURN COALESCE(result,jsonb_build_object(
    'tenant_id',p_organization_id,'organization_id',p_organization_id,
    'status','not_configured','billing_status','not_configured',
    'provider','not_connected','billing_source','not_connected',
    'entitlement_set','[]'::jsonb,'modules','[]'::jsonb,'quotas','{}'::jsonb
  ));
END
$function$;

REVOKE ALL ON FUNCTION public.get_account_subscription_summary(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_account_subscription_summary(uuid) TO authenticated;
COMMENT ON FUNCTION public.get_account_subscription_summary(uuid) IS 'Canonical current tenant subscription read model; no legacy organization plan fallback or payment secrets.';

COMMIT;
