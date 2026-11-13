-- Delta-only PG17.6 negative proof. Entire test is rolled back; no new persisted affair.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';detail jsonb;model jsonb;template jsonb;gate uuid;answers jsonb;decision text;n integer;
BEGIN
 detail:=public.p6_project_record_detail(tenant,project);
 IF (detail->'closeout'->>'canClose')::boolean OR NOT (detail->'closeout'->>'unresolved')::boolean THEN RAISE EXCEPTION 'FALSE_GREEN_CLOSEOUT';END IF;
 IF detail->'closeout'->'review'->>'decision'<>'NO_GO' THEN RAISE EXCEPTION 'EXISTING_NOGO_MISSING';END IF;
 model:=public.p6_business_read(tenant,'projects',0);
 SELECT value INTO template FROM jsonb_array_elements(model->'templates') WHERE value->>'kind'='CLOSURE' LIMIT 1;
 IF template IS NULL THEN RAISE EXCEPTION 'CLOSURE_TEMPLATE_MISSING';END IF;
 gate:=(public.p6_business_command(tenant,'START_GATE',gen_random_uuid(),project,jsonb_build_object('targetType','project','templateId',template->>'id'),'QA transactionnelle négative — aucun engagement réel')->>'id')::uuid;
 SELECT jsonb_agg(jsonb_build_object('key',value->>'key','result','OK','comment','Fixture négative : ne pas persister','evidence','QA uniquement : assertion de refus')) INTO answers FROM jsonb_array_elements(template->'criteria');
 PERFORM public.p6_business_command(tenant,'SAVE_GATE',gen_random_uuid(),gate,jsonb_build_object('answers',answers),'QA refus de faux vert');
 FOREACH decision IN ARRAY ARRAY['GO','CONDITIONAL_GO'] LOOP
  BEGIN
   PERFORM public.p6_business_command(tenant,'DECIDE_GATE',gen_random_uuid(),gate,jsonb_build_object('decision',decision),'QA : refus attendu malgré checklist verte');
   RAISE EXCEPTION 'CANONICAL_CLOSEOUT_DENIAL_EXPECTED';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'PROJECT_GATE_NOT_READY' THEN RAISE;END IF;END;
 END LOOP;
 BEGIN
  UPDATE public.project_projects SET status='closed' WHERE id=project AND organization_id=tenant;
  GET DIAGNOSTICS n=ROW_COUNT;IF n<>1 THEN RAISE EXCEPTION 'PROJECT_UPDATE_NOT_EXERCISED';END IF;
  RAISE EXCEPTION 'STATUS_CLOSE_DENIAL_EXPECTED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'PROJECT_CLOSEOUT_NOT_AUTHORIZED' THEN RAISE;END IF;END;
 BEGIN PERFORM public.p6_project_record_detail(gen_random_uuid(),project);RAISE EXCEPTION 'CROSS_TENANT_DENIAL_EXPECTED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'PROJECT_CLOSEOUT_DELTA: E1/ACT9 canonical admission, status denial, scoped read PASS';
END;$test$;
ROLLBACK;
