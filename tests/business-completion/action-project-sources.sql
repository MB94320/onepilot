BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';kind text;source uuid;item uuid;denied boolean;
BEGIN
 FOREACH kind IN ARRAY ARRAY['gate','review','requirement','project'] LOOP
  source:=CASE kind WHEN 'gate' THEN 'aa423aa2-4966-433c-a536-7b20bf02782a'::uuid WHEN 'review' THEN 'aa423aa2-4966-433c-a536-7b20bf02782a'::uuid WHEN 'requirement' THEN 'a2e4cb48-effd-49ac-bb39-6294f4c1edab'::uuid ELSE project END;
  item:=gen_random_uuid();
  INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,action_category,source_entity_type,source_entity_id,origin_type,origin_id)
  VALUES(item,tenant,project,'QA-SOURCE-'||item,'Fixture QA transactionnelle uniquement','open','high','monitoring',kind,source,kind,source);
  BEGIN UPDATE public.project_actions SET status='done',progress_percent=100 WHERE id=item;RAISE EXCEPTION 'PROOF_DENIAL_EXPECTED';EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'QUALITY_ACTION_PROOF_REQUIRED' THEN RAISE;END IF;END;
  BEGIN
   INSERT INTO public.project_actions(organization_id,project_id,code,title,status,priority,action_category,source_entity_type,source_entity_id,origin_type,origin_id)
   VALUES(tenant,project,'QA-FORGED-'||gen_random_uuid(),'Refus QA attendu','open','high','monitoring',kind,gen_random_uuid(),kind,gen_random_uuid());
   RAISE EXCEPTION 'SOURCE_DENIAL_EXPECTED';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'QUALITY_ACTION_SOURCE_SCOPE_DENIED' THEN RAISE;END IF;END;
 END LOOP;
 RAISE NOTICE 'ACTION_PROJECT_SOURCES: four origins on same Action master, forged source and unproved completion denied PASS';
END;$test$;
ROLLBACK;
