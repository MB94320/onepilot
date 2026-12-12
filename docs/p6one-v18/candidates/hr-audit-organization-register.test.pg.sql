-- Requires the isolated organization-draft test fixture and registered draft.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
DO $test$
DECLARE
  tenant constant uuid := 'bbb00000-0000-0000-0000-000000000001';
  other_tenant constant uuid := 'bbb00000-0000-0000-0000-000000000002';
  result jsonb;
  entry integer;
BEGIN
  FOR entry IN 1..11 LOOP
    PERFORM public.p6one_hr_audit_create(tenant, md5('hr-audit-register-' || entry)::uuid,
      'Registre fixture ' || entry, DATE '2026-12-12' + entry, 'Registry test only');
  END LOOP;
  result := public.p6one_hr_audit_list(tenant, '', 0);
  IF result->>'total' IS DISTINCT FROM '12'
    OR result->>'planned' IS DISTINCT FROM '12'
    OR result->>'inProgress' IS DISTINCT FROM '0'
    OR result->>'validated' IS DISTINCT FROM '0'
    OR result->>'canCreate' IS DISTINCT FROM 'true'
    OR jsonb_array_length(result->'rows') IS DISTINCT FROM 10
    OR result->'rows'->0->>'title' IS DISTINCT FROM 'Registre fixture 11' THEN
    RAISE EXCEPTION 'Invalid full registry scope or first page';
  END IF;
  IF (result->'rows'->0) ?| ARRAY['scope','template','assessment','comments','project_id'] THEN
    RAISE EXCEPTION 'Registry leaked detail or source fields';
  END IF;
  result := public.p6one_hr_audit_list(tenant, '', 500);
  IF result->>'page' IS DISTINCT FROM '1'
    OR jsonb_array_length(result->'rows') IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'Page boundary was not clamped';
  END IF;
  result := public.p6one_hr_audit_list(tenant, ' REGISTRE FIXTURE 11 ', 0);
  IF result->>'total' IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'Case-insensitive title filter failed';
  END IF;
  IF public.p6one_hr_audit_list(tenant, '%', 0)->>'total' IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'Search treated wildcard as a query operator';
  END IF;
  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', true);
  IF public.p6one_hr_audit_list(tenant, '', 0)->>'canCreate' IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'The reader received create authority';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_audit_list(other_tenant, '', 0);
    RAISE EXCEPTION 'Cross-tenant registry read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
  BEGIN
    PERFORM public.p6one_hr_audit_list(tenant, '', 0);
    RAISE EXCEPTION 'AAL1 registry read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$test$;
ROLLBACK;

DO $test$
BEGIN
 IF has_function_privilege('anon','public.p6one_hr_audit_list(uuid,text,integer)','execute')
   OR has_function_privilege('service_role','public.p6one_hr_audit_list(uuid,text,integer)','execute') THEN
   RAISE EXCEPTION 'Unexpected registry RPC privilege';
 END IF;
END
$test$;
