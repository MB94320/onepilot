\set ON_ERROR_STOP on

INSERT INTO public.privacy_retention_policies(
  organization_id, data_category, legal_basis, retention_months,
  action_after_expiry, status, created_by
) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Tenant A QA retention', 'Contrat', 12, 'review', 'active', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002', 'Tenant B QA retention', 'Contrat', 12, 'review', 'active', '00000000-0000-4000-8000-000000000001');

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);

DO $assertions$
DECLARE
  policy_count integer;
  result jsonb;
  v_request_id uuid;
  returned_keys text[];
BEGIN
  SELECT count(*) INTO policy_count
  FROM public.list_my_applicable_retention_policies();
  IF policy_count <> 5 THEN
    RAISE EXCEPTION 'ACTIVE_RETENTION_POLICY_READ_FAILED=%', policy_count;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.list_my_applicable_retention_policies()
    WHERE data_category = 'Tenant A QA retention'
      AND scope_label = 'OnePilot Demo'
  ) THEN
    RAISE EXCEPTION 'OWN_TENANT_RETENTION_POLICY_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.list_my_applicable_retention_policies()
    WHERE data_category = 'Tenant B QA retention'
  ) THEN
    RAISE EXCEPTION 'CROSS_TENANT_RETENTION_POLICY_LEAK';
  END IF;

  SELECT array_agg(key ORDER BY key) INTO returned_keys
  FROM (
    SELECT jsonb_object_keys(to_jsonb(policy)) AS key
    FROM public.list_my_applicable_retention_policies() policy
    LIMIT 6
  ) keys;
  IF returned_keys <> ARRAY[
    'action_after_expiry','data_category','legal_basis',
    'retention_months','scope_label','status'
  ]::text[] THEN
    RAISE EXCEPTION 'RETENTION_ALLOWLIST_FAILED=%', returned_keys;
  END IF;

  result := public.submit_account_privacy_request(
    '10000000-0000-4000-8000-000000000001',
    'rectification',
    'Recette Gate 12 PostgreSQL 17.6'
  );
  v_request_id := (result->>'request_id')::uuid;

  IF result->>'status' <> 'submitted' OR v_request_id IS NULL THEN
    RAISE EXCEPTION 'PRIVACY_REQUEST_RESULT_INVALID=%', result;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.account_privacy_requests request
    WHERE request.id = v_request_id
      AND request.user_id = '00000000-0000-4000-8000-000000000003'
      AND request.organization_id = '10000000-0000-4000-8000-000000000001'
      AND request.status = 'submitted'
  ) THEN
    RAISE EXCEPTION 'PRIVACY_REQUEST_PERSISTENCE_FAILED';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.authorization_audit_logs audit
    WHERE audit.resource_id = v_request_id
      AND audit.action_key = 'privacy_request_submitted'
      AND audit.decision = 'allow'
      AND audit.decision_source = 'system'
      AND audit.metadata->>'initiated_by' = 'self_service'
  ) THEN
    RAISE EXCEPTION 'PRIVACY_REQUEST_AUDIT_FAILED';
  END IF;
END
$assertions$;

DO $cross_tenant$
BEGIN
  BEGIN
    PERFORM public.submit_account_privacy_request(
      '10000000-0000-4000-8000-000000000002',
      'export',
      'Cross tenant request must be rejected'
    );
    RAISE EXCEPTION 'CROSS_TENANT_PRIVACY_REQUEST_ALLOWED';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;
END
$cross_tenant$;

SELECT set_config('request.jwt.claim.sub','',false);
DO $anonymous$
BEGIN
  BEGIN
    PERFORM public.list_my_applicable_retention_policies();
    RAISE EXCEPTION 'ANONYMOUS_RETENTION_READ_ALLOWED';
  EXCEPTION
    WHEN insufficient_privilege THEN NULL;
  END;
END
$anonymous$;

DO $security$
DECLARE
  function_count integer;
BEGIN
  SELECT count(*) INTO function_count
  FROM pg_proc procedure
  JOIN pg_namespace namespace ON namespace.oid = procedure.pronamespace
  WHERE namespace.nspname = 'public'
    AND procedure.proname IN ('list_my_applicable_retention_policies','submit_account_privacy_request')
    AND procedure.prosecdef
    AND procedure.proconfig @> ARRAY['search_path=pg_catalog, public, auth']
    AND procedure.proconfig @> ARRAY['row_security=off'];
  IF function_count <> 2 THEN
    RAISE EXCEPTION 'SECURITY_DEFINER_HARDENING_FAILED=%', function_count;
  END IF;

  IF has_function_privilege('anon','public.list_my_applicable_retention_policies()','EXECUTE')
     OR has_function_privilege('anon','public.submit_account_privacy_request(uuid,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'ANON_EXECUTE_NOT_REVOKED';
  END IF;
  IF NOT has_function_privilege('authenticated','public.list_my_applicable_retention_policies()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.submit_account_privacy_request(uuid,text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'AUTHENTICATED_EXECUTE_MISSING';
  END IF;
END
$security$;

SELECT 'ADMIN_PRIVACY_GATE12_PG17_PASS' AS result;
