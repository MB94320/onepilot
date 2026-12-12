DO $test$
DECLARE
  template jsonb := p6one_delivery.hr_audit_template_v1();
BEGIN
  IF template->>'id' <> 'P6ONE_HR_AUDIT' OR template->>'version' <> '1'
    OR jsonb_array_length(template->'themes') <> 8
    OR jsonb_array_length(template->'questions') <> 40 THEN
    RAISE EXCEPTION 'Invalid reference identity or size';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(template->'themes') AS themes(theme)
    WHERE (
      SELECT count(*)
      FROM jsonb_array_elements(template->'questions') AS questions(question)
      WHERE question->>'theme_code' = theme->>'code'
    ) <> 5
  ) THEN
    RAISE EXCEPTION 'Invalid reference theme assignment';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(template->'questions') WITH ORDINALITY AS questions(question, idx)
    WHERE question->>'code' <> 'RH-A' || lpad(idx::text, 2, '0')
      OR nullif(question->>'conformity_criteria', '') IS NULL
      OR nullif(question->>'evidence_examples', '') IS NULL
  ) THEN
    RAISE EXCEPTION 'Invalid question reference or evidence guidance';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS role(actor)
    WHERE has_function_privilege(actor, 'p6one_delivery.hr_audit_template_v1()', 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Application role can execute the private reference function';
  END IF;
END $test$;
