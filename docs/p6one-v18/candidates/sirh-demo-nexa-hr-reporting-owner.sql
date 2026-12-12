BEGIN;
SET LOCAL lock_timeout = '5s';

DO $configure$
DECLARE
  tenant_id uuid;
  recipient_id uuid;
  grant_id uuid;
  reason_key constant text := 'V11.2 DEMO · NEXA · DRH et préparation Audit RH';
BEGIN
  IF current_user <> 'postgres' OR current_database() <> 'postgres'
    OR current_setting('p6one.demo360_target_project_ref', true) IS DISTINCT FROM 'rstazhtzkfftspusooqc'
    OR to_regprocedure('p6one_delivery.require_hr_audit_access(uuid,boolean)') IS NULL
  THEN RAISE EXCEPTION 'V112_NEXA_REPORTING_TARGET_REQUIRED'; END IF;

  SELECT o.id, u.id INTO STRICT tenant_id, recipient_id
  FROM public.organizations o
  JOIN public.organization_members m ON m.organization_id = o.id
  JOIN auth.users u ON u.id = m.user_id
  JOIN public.profiles p ON p.id = u.id
  WHERE o.slug = 'nexa-conseil' AND o.id::text LIKE 'd3600000-0000-4000-8002-%'
    AND u.email = 'nexa-conseil.owner@demo360.example.test'
    AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
    AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
    AND m.role = 'owner' AND m.status = 'active' AND m.starts_at <= statement_timestamp()
    AND m.ends_at IS NULL AND m.revoked_at IS NULL AND m.suspended_at IS NULL
    AND EXISTS (SELECT FROM auth.mfa_factors f WHERE f.user_id = u.id AND f.status = 'verified')
  FOR SHARE OF o, m, u, p;

  -- Prevent a racing scoped allow or deny between preflight and insertion.
  LOCK TABLE public.canonical_access_grants IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (
    SELECT FROM public.canonical_access_grants g
    WHERE (g.organization_id, g.user_id, g.module_key, g.permission_key)
      = (tenant_id, recipient_id, 'resources', 'READ')
      AND ((g.scope_key = 'reporting' AND (g.scope_id IS NULL OR g.scope_id = tenant_id))
        OR (g.scope_key = 'tenant' AND (g.scope_id IS NULL OR g.scope_id = tenant_id) AND g.effect = 'deny'))
      AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at > statement_timestamp())
      AND NOT (g.scope_key = 'reporting' AND g.scope_id IS NOT DISTINCT FROM tenant_id
        AND g.effect = 'allow' AND g.starts_at <= statement_timestamp() AND g.ends_at IS NULL AND g.reason = reason_key)
  ) THEN RAISE EXCEPTION 'V112_NEXA_REPORTING_EXISTING_RULE_REVIEW'; END IF;

  SELECT id INTO grant_id FROM public.canonical_access_grants
  WHERE (organization_id, user_id, module_key, permission_key, scope_key, scope_id, effect, reason)
    = (tenant_id, recipient_id, 'resources', 'READ', 'reporting', tenant_id, 'allow', reason_key)
    AND revoked_at IS NULL AND starts_at <= statement_timestamp() AND ends_at IS NULL;
  IF grant_id IS NOT NULL THEN RETURN; END IF;

  INSERT INTO public.canonical_access_grants
    (organization_id, user_id, module_key, permission_key, scope_key, scope_id, effect, reason)
  VALUES (tenant_id, recipient_id, 'resources', 'READ', 'reporting', tenant_id, 'allow', reason_key)
  RETURNING id INTO grant_id;

  INSERT INTO public.canonical_audit_events
    (organization_id, action_key, target_type, target_id, result, metadata)
  VALUES (tenant_id, 'admin.synthetic_hr_reporting.provisioned', 'canonical_access_grant', grant_id, 'success',
    jsonb_build_object('source', 'V11.2 Founder DEMO configuration', 'userId', recipient_id,
      'scopeId', tenant_id, 'grant', 'resources.READ.reporting', 'responsibility', 'DRH et préparation Audit RH NEXA'));
END
$configure$;

COMMIT;
