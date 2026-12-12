-- Requires the isolated HR audit fixture and canonical QMS action and response triggers.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims',
 '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
DO $test$
DECLARE
 tenant constant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
 action_id constant uuid := 'eee00000-0000-0000-0000-000000000001';
 questions jsonb := public.p6one_hr_audit_read(tenant,audit)->'template'->'questions';
 first_question uuid := (questions->0->>'id')::uuid;
 na_question uuid := (questions->2->>'id')::uuid;
 result jsonb;
 due date := current_date+10;
BEGIN
 result := public.p6one_hr_audit_action_create(tenant,audit,first_question,3,action_id,
   'Vérifier le plan de couverture',due,'Revue de couverture tracée');
 IF NOT EXISTS (
   SELECT 1 FROM jsonb_array_elements(result->'actions') item
   WHERE item->>'id'=action_id::text AND item->>'questionId'=first_question::text
    AND item->>'number' LIKE 'ACT-%' AND item->>'status'='todo' AND item->>'owner' IS NULL
 ) OR result->'assessment'->>'openActions' IS DISTINCT FROM '1'
   OR (result->'assessment'->>'provisionalScore')::numeric IS DISTINCT FROM 25::numeric
   OR NOT EXISTS (SELECT 1 FROM public.project_actions a WHERE a.id=action_id AND a.project_id IS NULL) THEN
   RAISE EXCEPTION 'Action was not persisted in the existing QMS register or counted';
 END IF;
 IF public.p6one_hr_audit_action_create(tenant,audit,first_question,3,action_id,
   'Vérifier le plan de couverture',due,'Revue de couverture tracée') IS DISTINCT FROM result THEN
   RAISE EXCEPTION 'Identical retry did not return the same action';
 END IF;

 BEGIN
   PERFORM public.p6one_hr_audit_action_create(tenant,audit,first_question,2,
     'eee00000-0000-0000-0000-000000000002','Ancien constat',due,'Action');
   RAISE EXCEPTION 'An action was created from a stale response';
 EXCEPTION WHEN serialization_failure THEN NULL;
 END;
 BEGIN
   PERFORM public.p6one_hr_audit_action_create(tenant,audit,na_question,1,
     'eee00000-0000-0000-0000-000000000002','Non applicable',due,'Action');
   RAISE EXCEPTION 'A non-applicable answer was linked to corrective action';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   UPDATE public.project_actions SET status='closed' WHERE id=action_id;
   RAISE EXCEPTION 'Linked action bypassed QMS closure proof';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'QUALITY_ACTION_PROOF_REQUIRED' THEN RAISE; END IF;
 END;

 PERFORM set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}',false);
 IF EXISTS(SELECT 1 FROM public.project_actions WHERE id=action_id)
   OR EXISTS(SELECT 1 FROM public.project_audit_events WHERE entity_id=action_id) THEN
  RAISE EXCEPTION 'HR action or journal escaped RH Reporting confidentiality';
 END IF;
 BEGIN
   PERFORM public.p6one_hr_audit_actions_read(tenant,audit);
   RAISE EXCEPTION 'QMS actor without HR Reporting read the action';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}',false);
 BEGIN
   PERFORM public.p6one_hr_audit_actions_read(tenant,audit);
   RAISE EXCEPTION 'AAL1 actor read the action';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END
$test$;
RESET ROLE;

DO $test$
DECLARE
 action_id constant uuid := 'eee00000-0000-0000-0000-000000000001';
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM public.project_audit_events e WHERE e.entity_table='project_actions'
     AND e.entity_id=action_id AND e.project_id IS NULL AND e.action='insert'
     AND e.actor_user_id='aaa00000-0000-0000-0000-000000000001'
     AND e.after_data->>'source_reference'='RH-A01'
 ) OR (
   SELECT count(*) FROM public.project_actions a WHERE a.project_id IS NULL AND a.origin_type='audit'
 ) <> 1 THEN RAISE EXCEPTION 'Canonical action source or journal event missing'; END IF;
 IF has_function_privilege('anon','public.p6one_hr_audit_actions_read(uuid,uuid)','execute')
  OR has_function_privilege('service_role','public.p6one_hr_audit_action_create(uuid,uuid,uuid,integer,uuid,text,date,text)','execute')
 THEN RAISE EXCEPTION 'Unexpected action command privilege'; END IF;
END
$test$;
