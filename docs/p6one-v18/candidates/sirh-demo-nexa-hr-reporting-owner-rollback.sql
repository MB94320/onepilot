BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  tenant_id uuid;
  recipient_id uuid;
  grant_id uuid;
  reason_key constant text := 'V11.2 DEMO · NEXA · DRH et préparation Audit RH';
BEGIN
  IF current_user <> 'postgres' OR current_database() <> 'postgres'
    OR current_setting('p6one.demo360_target_project_ref', true) IS DISTINCT FROM 'rstazhtzkfftspusooqc'
  THEN RAISE EXCEPTION 'V112_NEXA_REPORTING_TARGET_REQUIRED'; END IF;

  -- Use the named original receipt. Membership, MFA and email may since have changed.
  SELECT (a.metadata->>'scopeId')::uuid, (a.metadata->>'userId')::uuid, a.target_id
  INTO STRICT tenant_id, recipient_id, grant_id
  FROM public.canonical_audit_events a
  JOIN public.organizations o ON o.id = a.organization_id
  WHERE a.target_id = current_setting('p6one.v112_nexa_reporting_grant_id', true)::uuid
    AND o.slug = 'nexa-conseil' AND o.id::text LIKE 'd3600000-0000-4000-8002-%'
    AND a.action_key = 'admin.synthetic_hr_reporting.provisioned' AND a.target_type = 'canonical_access_grant'
    AND a.result = 'success' AND a.metadata->>'grant' = 'resources.READ.reporting'
    AND a.metadata->>'source' = 'V11.2 Founder DEMO configuration';

  WITH revoked AS (
    UPDATE public.canonical_access_grants SET revoked_at = statement_timestamp()
    WHERE (id, organization_id, user_id, module_key, permission_key, scope_key, scope_id, effect, reason)
      = (grant_id, tenant_id, recipient_id, 'resources', 'READ', 'reporting', tenant_id, 'allow', reason_key)
      AND revoked_at IS NULL AND ends_at IS NULL
    RETURNING id
  )
  INSERT INTO public.canonical_audit_events
    (organization_id, action_key, target_type, target_id, result, metadata)
  SELECT tenant_id, 'admin.synthetic_hr_reporting.revoked', 'canonical_access_grant', id, 'success',
    jsonb_build_object('source', 'V11.2 DEMO rollback', 'userId', recipient_id,
      'scopeId', tenant_id, 'grant', 'resources.READ.reporting')
  FROM revoked;
END
$rollback$;

COMMIT;
