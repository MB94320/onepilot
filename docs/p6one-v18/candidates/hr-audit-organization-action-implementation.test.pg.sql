-- Run after the isolated HR audit/action exact owner fixture and successful assignment.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
DO $test$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000001';
 action_id uuid := 'eee00000-0000-0000-0000-000000000001';
 rev timestamptz;
 saved jsonb;
BEGIN
 rev:=(public.p6one_hr_audit_action_owner_choices(tenant,audit,action_id,'')->>'updatedAt')::timestamptz;
 BEGIN
   PERFORM public.p6one_hr_audit_action_record_implementation(tenant,audit,action_id,rev-interval '1 second',CURRENT_DATE,'Résultat synthétique','GED-A02');
   RAISE EXCEPTION 'Stale write succeeded';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
   PERFORM public.p6one_hr_audit_action_record_implementation('bbb00000-0000-0000-0000-000000000002',audit,action_id,rev,CURRENT_DATE,'Résultat synthétique','GED-A02');
   RAISE EXCEPTION 'Other tenant succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6one_hr_audit_action_record_implementation(tenant,'ccc00000-0000-0000-0000-000000000002',action_id,rev,CURRENT_DATE,'Résultat synthétique','GED-A02');
   RAISE EXCEPTION 'Other audit succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.p6one_hr_audit_action_record_implementation(tenant,audit,action_id,rev,CURRENT_DATE+1,'Résultat synthétique','GED-A02');
   RAISE EXCEPTION 'Future date succeeded';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}',true);
 BEGIN
   PERFORM public.p6one_hr_audit_action_record_implementation(tenant,audit,action_id,rev,CURRENT_DATE,'Résultat synthétique','GED-A02');
   RAISE EXCEPTION 'AAL1 succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
 saved:=public.p6one_hr_audit_action_record_implementation(tenant,audit,action_id,rev,CURRENT_DATE,'Résultat synthétique','GED-A02');
 IF saved->>'status' IS DISTINCT FROM 'done' OR saved->>'actionId' IS DISTINCT FROM action_id::text
 OR saved IS DISTINCT FROM public.p6one_hr_audit_action_record_implementation(tenant,audit,action_id,rev,CURRENT_DATE,'Résultat synthétique','GED-A02')
 OR public.p6one_hr_audit_actions_read(tenant,audit)->'actions'->0->>'status' IS DISTINCT FROM 'done'
 THEN RAISE EXCEPTION 'Unexpected implementation or retry response'; END IF;
END
$test$;
RESET ROLE;

DO $persisted$
BEGIN
 IF NOT EXISTS (SELECT FROM public.project_actions a WHERE id='eee00000-0000-0000-0000-000000000001' AND project_id IS NULL
  AND owner_employee_id='fff00000-0000-0000-0000-000000000001' AND status='done' AND progress_percent=100
  AND actual_completion_date=CURRENT_DATE AND proof_reference='GED-A02' AND actual_result='Résultat synthétique'
  AND effectiveness_status IS DISTINCT FROM 'effective' AND closure_validated IS NOT TRUE)
 OR (SELECT count(*) FROM public.project_audit_events WHERE entity_table='project_actions'
   AND entity_id='eee00000-0000-0000-0000-000000000001' AND before_data->>'status'='todo' AND after_data->>'status'='done')<>1
 THEN RAISE EXCEPTION 'Canonical action persistence/audit changed scope or approved effectiveness'; END IF;
END
$persisted$;
