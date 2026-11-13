-- Run against the installed clone only. All test metadata changes roll back.
BEGIN;
DO $test$
DECLARE prior public.project_audits; after_row jsonb; checked integer:=0;
BEGIN
 FOR prior IN SELECT * FROM public.project_audits WHERE status='completed' AND workflow_stage NOT IN ('validated','closed') LOOP
  UPDATE public.project_audits SET comments=coalesce(comments,'')||' [QA_ROLLBACK_METADATA_ONLY]' WHERE id=prior.id;
  SELECT to_jsonb(a) INTO after_row FROM public.project_audits a WHERE id=prior.id;
  IF (after_row-'comments') IS DISTINCT FROM (to_jsonb(prior)-'comments') THEN RAISE EXCEPTION 'LEGACY_METADATA_CHANGED_RESULT';END IF;
  PERFORM public.refresh_project_audit_score(prior.id);
  IF (SELECT to_jsonb(a) FROM public.project_audits a WHERE id=prior.id) IS DISTINCT FROM after_row THEN RAISE EXCEPTION 'LEGACY_REFRESH_CHANGED_RESULT';END IF;
  BEGIN
   UPDATE public.project_audits SET overall_score=coalesce(overall_score,0)+1 WHERE id=prior.id;
   RAISE EXCEPTION 'LEGACY_SCORE_TAMPERING_ACCEPTED';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_LEGACY_RESULT_IMMUTABLE' THEN RAISE;END IF;END;
  BEGIN
   INSERT INTO public.project_audit_responses(id,organization_id,project_id,audit_id,theme_id,question_id,answer)
   VALUES(gen_random_uuid(),prior.organization_id,prior.project_id,prior.id,gen_random_uuid(),gen_random_uuid(),'yes');
   RAISE EXCEPTION 'LEGACY_RESPONSE_TAMPERING_ACCEPTED';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AUDIT_VALIDATED_IMMUTABLE' THEN RAISE;END IF;END;
  checked:=checked+1;
 END LOOP;
 IF checked=0 THEN RAISE EXCEPTION 'NO_LEGACY_TERMINAL_FIXTURE';END IF;
 RAISE NOTICE 'PASS: % terminal legacy audits preserve results and deny new responses; metadata-only tests roll back',checked;
END $test$;
ROLLBACK;
