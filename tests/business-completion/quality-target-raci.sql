-- New RACI supplement only, current audit unchanged after rollback.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE target uuid:='1140cded-ad3c-4ecc-b6bb-af79360a5723';old_questions jsonb;old_answers jsonb;captured jsonb;
BEGIN
 SELECT template_snapshot INTO old_questions FROM public.project_audits WHERE id=target;
 SELECT jsonb_agg(to_jsonb(r) ORDER BY id) INTO old_answers FROM public.project_audit_responses r WHERE audit_id=target;
 UPDATE public.project_audits SET raci_template_version=1 WHERE id=target;
 SELECT raci_snapshot INTO captured FROM public.project_audits WHERE id=target;
 IF captured->>'id'<>'QUALITY_TARGET_P6ONE_RACI' OR jsonb_array_length(captured->'themes')<>22 OR (captured->>'version')::int<>1 OR captured->>'capturedBy'<>auth.uid()::text THEN RAISE EXCEPTION 'RACI_CAPTURE_WRONG:%',captured;END IF;
 IF (SELECT sum(jsonb_array_length(t->'practices')) FROM jsonb_array_elements(captured->'themes') t)<>88 THEN RAISE EXCEPTION 'RACI_PRACTICES_INCOMPLETE';END IF;
 IF (SELECT template_snapshot FROM public.project_audits WHERE id=target) IS DISTINCT FROM old_questions THEN RAISE EXCEPTION 'RACI_CHANGED_QUESTION_SNAPSHOT';END IF;
 IF (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM public.project_audit_responses r WHERE audit_id=target) IS DISTINCT FROM old_answers THEN RAISE EXCEPTION 'RACI_CHANGED_ANSWERS';END IF;
 BEGIN UPDATE public.project_audits SET raci_snapshot='{}' WHERE id=target;RAISE EXCEPTION 'EXPECTED_RACI_IMMUTABILITY';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_RACI_IMMUTABLE' THEN RAISE;END IF;END;
 RAISE NOTICE 'QUALITY_TARGET_RACI: 22 themes, 88 practices, author, immutable capture, unchanged questions/answers PASS';
END;$test$;
ROLLBACK;
