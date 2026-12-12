-- Requires the isolated HR audit response fixture with three saved responses.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
DO $test$
DECLARE
  tenant constant uuid := 'bbb00000-0000-0000-0000-000000000001';
  other_tenant constant uuid := 'bbb00000-0000-0000-0000-000000000002';
  audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
  questions jsonb := public.p6one_hr_audit_read(tenant,audit)->'template'->'questions';
  first_question uuid := (questions->0->>'id')::uuid;
  second_question uuid := (questions->1->>'id')::uuid;
  reviewed jsonb;
  scope jsonb;
BEGIN
  scope := public.p6one_hr_audit_review_scope(tenant,audit);
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(scope->'questions') row
    WHERE row->>'questionId' = first_question::text AND row->>'reason'='independence'
  ) THEN RAISE EXCEPTION 'The author should see the independence restriction'; END IF;

  BEGIN
    PERFORM public.p6one_hr_audit_review_response(tenant,audit,first_question,2);
    RAISE EXCEPTION 'The author approved their own response';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'HR_AUDIT_REVIEW_INDEPENDENT' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', false);
  IF public.p6one_hr_audit_review_scope(tenant,audit)->>'canReview' IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'Write-only actor received review authority';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_audit_review_response(tenant,audit,first_question,2);
    RAISE EXCEPTION 'Write-only actor reviewed a response';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}', false);
  scope := public.p6one_hr_audit_review_scope(tenant,audit);
  IF scope->>'canReview' IS DISTINCT FROM 'true' OR NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(scope->'questions') row
    WHERE row->>'questionId'=first_question::text AND row->>'revision'='2' AND row->>'reason' IS NULL
  ) THEN RAISE EXCEPTION 'Eligible independent reviewer cannot see an actionable response'; END IF;

  BEGIN
    PERFORM public.p6one_hr_audit_review_response(tenant,audit,first_question,1);
    RAISE EXCEPTION 'Reviewer approved an obsolete revision';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  BEGIN
    PERFORM public.p6one_hr_audit_review_response(tenant,audit,second_question,1);
    RAISE EXCEPTION 'Reviewer approved a response without evidence';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.p6one_hr_audit_review_response(other_tenant,audit,first_question,2);
    RAISE EXCEPTION 'Cross-tenant response was approved';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  reviewed := public.p6one_hr_audit_review_response(tenant,audit,first_question,2);
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(reviewed->'responses') row
    WHERE row->>'questionId' = first_question::text AND row->>'revision'='3' AND row->>'status'='validated'
      AND row->>'answer'='no' AND row->>'evidence'='RH-REF-02'
  ) OR public.p6one_hr_audit_read(tenant,audit)->>'stage' IS DISTINCT FROM 'auditing'
    OR (reviewed->'assessment'->>'provisionalScore')::numeric IS DISTINCT FROM 25::numeric
    OR public.p6one_hr_audit_review_response(tenant,audit,first_question,2) IS DISTINCT FROM reviewed THEN
    RAISE EXCEPTION 'Independent review mutated the finding, audit stage, score or revision history';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(public.p6one_hr_audit_review_scope(tenant,audit)->'questions') row
    WHERE row->>'questionId' = first_question::text
  ) THEN RAISE EXCEPTION 'A validated response returned in the review scope'; END IF;

  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}', false);
  BEGIN
    PERFORM public.p6one_hr_audit_review_scope(tenant,audit);
    RAISE EXCEPTION 'AAL1 review scope was visible';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$test$;
RESET ROLE;

DO $test$
DECLARE
  audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
  reviewed public.project_audit_responses;
BEGIN
  SELECT * INTO reviewed FROM public.project_audit_responses
  WHERE audit_id = audit AND project_id IS NULL AND workflow_status='validated';
  IF reviewed.id IS NULL OR reviewed.validated_at IS NULL
    OR reviewed.validated_by IS DISTINCT FROM 'aaa00000-0000-0000-0000-000000000005'::uuid
    OR reviewed.auditor_user_id IS DISTINCT FROM 'aaa00000-0000-0000-0000-000000000001'::uuid
    OR reviewed.reviewed_at IS DISTINCT FROM (reviewed.assessment_history->1->>'reviewed_at')::timestamptz
    OR jsonb_array_length(reviewed.assessment_history) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'The canonical review did not preserve the author and prior values';
  END IF;
  IF (
    SELECT count(*) FROM public.project_audit_events WHERE entity_table='project_audit_responses'
      AND entity_id=reviewed.id AND project_id IS NULL
      AND action='update' AND actor_user_id='aaa00000-0000-0000-0000-000000000005'
      AND after_data->>'workflow_status'='validated'
  ) <> 1 THEN RAISE EXCEPTION 'Canonical reviewer event missing or duplicated'; END IF;
  IF has_function_privilege('anon','public.p6one_hr_audit_review_scope(uuid,uuid)','execute')
    OR has_function_privilege('service_role','public.p6one_hr_audit_review_response(uuid,uuid,uuid,integer)','execute') THEN
    RAISE EXCEPTION 'Unexpected review RPC privilege';
  END IF;
END
$test$;
