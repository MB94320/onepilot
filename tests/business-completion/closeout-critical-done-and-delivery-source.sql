-- New delta only. All fixture changes rolled back; E1 and ACT9 persisted states untouched.
BEGIN;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
-- Private requirement fixture isolated by the local test owner; do NOT grant table access.
UPDATE p6one_delivery.business_requirements SET conformity='compliant' WHERE id='a2e4cb48-effd-49ac-bb39-6294f4c1edab';
SET LOCAL ROLE authenticated;
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';control uuid;model jsonb;
BEGIN
 UPDATE public.project_actions SET status='done',proof_reference='QA negative transaction only — not industrial closure' WHERE id='7673c79f-ecb8-4db1-af8f-a873ba142df0';
 model:=public.p6_project_record_detail(tenant,project);
 IF NOT (model->'closeout'->>'unresolved')::boolean THEN RAISE EXCEPTION 'CRITICAL_DONE_FALSE_GREEN';END IF;
 UPDATE public.project_actions SET status='closed' WHERE id='7673c79f-ecb8-4db1-af8f-a873ba142df0';
 model:=public.p6_project_record_detail(tenant,project);
 IF (model->'closeout'->>'unresolved')::boolean THEN RAISE EXCEPTION 'APPROVED_CLOSE_NOT_RECOGNIZED';END IF;
 IF (model->'closeout'->>'canClose')::boolean THEN RAISE EXCEPTION 'IMMUTABLE_NOGO_WAS_BYPASSED';END IF;
 model:=public.p6_project_requirement_detail(tenant,project);
 SELECT (item->>'id')::uuid INTO control FROM jsonb_array_elements(model->'gates') item WHERE item->>'target_type'='deliverable' LIMIT 1;
 IF control IS NULL THEN RAISE EXCEPTION 'DELIVERY_CONTROL_FIXTURE_MISSING';END IF;
 INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,source_entity_type,source_entity_id,source_reference,origin_type,origin_id)
 VALUES(gen_random_uuid(),tenant,project,'QA-ROLLBACK-CONTROL','QA scoped delivery control action','open','normal','gate',control,'QA transaction only','gate',control);
 BEGIN
 INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,source_entity_type,source_entity_id,origin_type,origin_id)
 VALUES(gen_random_uuid(),tenant,project,'QA-ROLLBACK-FORGED','QA forged control','open','normal','gate',gen_random_uuid(),'gate',gen_random_uuid());
 RAISE EXCEPTION 'FORGED_SOURCE_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'DELTA PASS: critical Done remains blocking; approved evidenced closure distinguished; immutable NOGO; scoped delivery control action; forged source deny';
END;$test$;
ROLLBACK;
