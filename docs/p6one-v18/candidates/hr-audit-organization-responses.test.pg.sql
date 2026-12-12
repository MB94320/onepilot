-- Requires the isolated organization-draft fixture and its persisted 40-question audit.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
DO $test$
DECLARE
  tenant constant uuid := 'bbb00000-0000-0000-0000-000000000001';
  other_tenant constant uuid := 'bbb00000-0000-0000-0000-000000000002';
  audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
  template jsonb := public.p6one_hr_audit_read(tenant,audit)->'template'->'questions';
  first_question uuid := (template->0->>'id')::uuid;
  second_question uuid := (template->1->>'id')::uuid;
  third_question uuid := (template->2->>'id')::uuid;
  fourth_question uuid := (template->3->>'id')::uuid;
  result jsonb;
  edits jsonb;
BEGIN
  result := public.p6one_hr_audit_responses_read(tenant,audit);
  IF result->>'canWrite' IS DISTINCT FROM 'true'
    OR jsonb_array_length(result->'responses') IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'Invalid initial response workspace';
  END IF;

  edits := jsonb_build_array(
    jsonb_build_object('questionId',first_question,'revision',0,'answer','yes','evidence','RH-REF-01'),
    jsonb_build_object('questionId',second_question,'revision',0,'answer','partial','finding','Coverage to improve'),
    jsonb_build_object('questionId',third_question,'revision',0,'answer','na','comment','Outside the audit sample')
  );
  result := public.p6one_hr_audit_responses_save(tenant,audit,edits);
  IF jsonb_array_length(result->'responses') IS DISTINCT FROM 3
    OR (result->'assessment'->>'provisionalScore')::numeric IS DISTINCT FROM 75::numeric
    OR result->'assessment'->>'score' IS NOT NULL
    OR result->'assessment'->>'applicable' IS DISTINCT FROM '39'
    OR public.p6one_hr_audit_read(tenant,audit)->>'stage' IS DISTINCT FROM 'auditing' THEN
    RAISE EXCEPTION 'QMS score and workflow did not reflect the saved batch';
  END IF;
  IF public.p6one_hr_audit_responses_save(tenant,audit,edits) IS DISTINCT FROM result THEN
    RAISE EXCEPTION 'An exact retry changed the response batch';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(result->'responses') response
    WHERE response->>'questionId'=second_question::text AND response->>'status'='reserved'
      AND response->>'revision'='1' AND response->>'finding'='Coverage to improve'
  ) OR EXISTS(
    SELECT 1 FROM public.project_audit_responses WHERE audit_id=audit
  ) OR EXISTS(
    SELECT 1 FROM public.project_audit_events WHERE entity_table='project_audit_responses' AND project_id IS NULL
  ) THEN
    RAISE EXCEPTION 'QMS response state or confidentiality boundary failed';
  END IF;

  result := public.p6one_hr_audit_responses_save(tenant,audit,
    jsonb_build_array(jsonb_build_object('questionId',first_question,'revision',1,'answer','no',
      'evidence','RH-REF-02','finding','Additional finding')));
  IF (result->'assessment'->>'provisionalScore')::numeric IS DISTINCT FROM 25::numeric THEN
    RAISE EXCEPTION 'QMS score did not refresh after the revision';
  END IF;

  BEGIN
    PERFORM public.p6one_hr_audit_responses_save(tenant,audit,jsonb_build_array(
      jsonb_build_object('questionId',fourth_question,'revision',0,'answer','yes'),
      jsonb_build_object('questionId',first_question,'revision',1,'answer','partial')));
    RAISE EXCEPTION 'Stale batch saved';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  IF jsonb_array_length(public.p6one_hr_audit_responses_read(tenant,audit)->'responses') <> 3 THEN
    RAISE EXCEPTION 'Stale batch was partially applied';
  END IF;

  BEGIN
    PERFORM public.p6one_hr_audit_responses_save(tenant,audit,jsonb_build_array(
      jsonb_build_object('questionId',fourth_question,'revision',0,'answer','na')));
    RAISE EXCEPTION 'Unjustified NA saved';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  BEGIN
    PERFORM public.p6one_hr_audit_responses_save(tenant,audit,jsonb_build_array(
      jsonb_build_object('questionId','aaa00000-0000-0000-0000-000000000005','revision',0,'answer','yes')));
    RAISE EXCEPTION 'Question outside the frozen reference saved';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.p6one_hr_audit_responses_read(other_tenant,audit);
    RAISE EXCEPTION 'Cross-tenant response read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}', false);
  BEGIN
    PERFORM public.p6one_hr_audit_responses_save(tenant,audit,jsonb_build_array(
      jsonb_build_object('questionId',second_question,'revision',1,'answer','yes','evidence','RH-REF-02')));
    RAISE EXCEPTION 'Reevaluation was saved without QMS approval rights';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'AUDIT_REEVALUATION_APPROVE_DENIED' THEN RAISE; END IF;
  END;

  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', false);
  IF public.p6one_hr_audit_responses_read(tenant,audit)->>'canWrite' IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'A reader can write responses';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_audit_responses_save(tenant,audit,edits);
    RAISE EXCEPTION 'Reader saved an audit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', false);
  BEGIN
    PERFORM public.p6one_hr_audit_responses_read(tenant,audit);
    RAISE EXCEPTION 'AAL1 response read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$test$;
RESET ROLE;

DO $test$
DECLARE
  audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
  id_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.project_audit_responses WHERE audit_id=audit AND project_id IS NULL
      AND revision=2 AND answer='no' AND assessment_history->0->>'answer'='yes'
      AND auditor_user_id='aaa00000-0000-0000-0000-000000000001'
  ) THEN
    RAISE EXCEPTION 'The canonical QMS response revision is missing';
  END IF;
  SELECT count(*) INTO id_count FROM public.project_audit_events e
  WHERE e.entity_table='project_audit_responses' AND e.project_id IS NULL
    AND e.after_data->>'audit_id'=audit::text AND e.actor_user_id='aaa00000-0000-0000-0000-000000000001';
  IF id_count <> 4 THEN RAISE EXCEPTION 'Unexpected number of QMS events: %', id_count; END IF;
  IF has_function_privilege('anon','public.p6one_hr_audit_responses_read(uuid,uuid)','execute')
    OR has_function_privilege('service_role','public.p6one_hr_audit_responses_save(uuid,uuid,jsonb)','execute') THEN
    RAISE EXCEPTION 'Unexpected response RPC privilege';
  END IF;
END
$test$;
