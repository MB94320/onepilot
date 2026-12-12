-- Requires the isolated HR audit/action fixture and an INVOKER QMS roster with visibility controls.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims',
 '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
DO $test$
DECLARE
 tenant constant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
 target_action constant uuid := 'eee00000-0000-0000-0000-000000000001';
 owner_one constant uuid := 'fff00000-0000-0000-0000-000000000001';
 owner_two constant uuid := 'fff00000-0000-0000-0000-000000000002';
 result jsonb;
 assigned jsonb;
 first_revision timestamptz;
BEGIN
 result := public.p6one_hr_audit_action_owner_choices(tenant,audit,target_action,'');
 IF result->>'actionId' IS DISTINCT FROM target_action::text
   OR jsonb_array_length(result->'people') IS DISTINCT FROM 0 OR result->>'ownerId' IS NOT NULL THEN
  RAISE EXCEPTION 'Lookup disclosed a roster without a search or used an unexpected action';
 END IF;
 first_revision := (result->>'updatedAt')::timestamptz;

 result := public.p6one_hr_audit_action_owner_choices(tenant,audit,target_action,'  SYNTHETIQUE  ');
 IF jsonb_array_length(result->'people') IS DISTINCT FROM 2 OR EXISTS (
   SELECT 1 FROM jsonb_array_elements(result->'people') e
   WHERE (e->>'id')::uuid NOT IN (owner_one,owner_two) OR e ? 'organization_id'
 ) THEN RAISE EXCEPTION 'Lookup did not keep the ordinary roster, activity or field scope'; END IF;
 IF jsonb_array_length(public.p6one_hr_audit_action_owner_choices(tenant,audit,target_action,'%_')->'people') <> 0 THEN
  RAISE EXCEPTION 'Search operators were evaluated instead of treated literally';
 END IF;

 assigned := public.p6one_hr_audit_action_assign(tenant,audit,target_action,first_revision,owner_one);
 IF assigned->>'ownerId' IS DISTINCT FROM owner_one::text
   OR assigned->>'ownerName' IS DISTINCT FROM 'Alice SYNTHETIQUE'
   OR (assigned->>'updatedAt')::timestamptz IS NOT DISTINCT FROM first_revision
   OR public.p6one_hr_audit_action_assign(tenant,audit,target_action,first_revision,owner_one) IS DISTINCT FROM assigned
   OR NOT EXISTS (
     SELECT 1 FROM jsonb_array_elements(public.p6one_hr_audit_actions_read(tenant,audit)->'actions') a
     WHERE a->>'id'=target_action::text AND a->>'owner'='Alice SYNTHETIQUE' AND a->>'status'='todo'
   ) THEN RAISE EXCEPTION 'Assignment failed to persist an exact canonical name and revision'; END IF;

 BEGIN
  PERFORM public.p6one_hr_audit_action_assign(tenant,audit,target_action,first_revision,owner_two);
  RAISE EXCEPTION 'Concurrent stale reassignment was allowed';
 EXCEPTION WHEN serialization_failure THEN NULL;
 END;


 BEGIN
  PERFORM public.p6one_hr_audit_action_assign(tenant,audit,target_action,(assigned->>'updatedAt')::timestamptz,
   'fff00000-0000-0000-0000-000000000003');
  RAISE EXCEPTION 'Inactive owner was assigned';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM <> 'HR_AUDIT_ACTION_OWNER_INELIGIBLE' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_assign(tenant,audit,target_action,(assigned->>'updatedAt')::timestamptz,
   'fff00000-0000-0000-0000-000000000004');
  RAISE EXCEPTION 'Owner outside the organization was assigned';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_assign(tenant,audit,target_action,(assigned->>'updatedAt')::timestamptz,
   'fff00000-0000-0000-0000-000000000005');
  RAISE EXCEPTION 'Same-tenant owner hidden by roster RLS was assigned';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_owner_choices(tenant,'ccc00000-0000-0000-0000-000000000002',target_action,'SYNTHETIQUE');
  RAISE EXCEPTION 'Action was read under an unrelated audit';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 PERFORM set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}',false);
 BEGIN
  PERFORM public.p6one_hr_audit_action_owner_choices(tenant,audit,target_action,'SYNTHETIQUE');
  RAISE EXCEPTION 'Read-only actor accessed the owner operation';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 PERFORM set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}',false);
 BEGIN
  PERFORM public.p6one_hr_audit_action_assign(tenant,audit,target_action,(assigned->>'updatedAt')::timestamptz,owner_two);
  RAISE EXCEPTION 'AAL1 actor reassigned the action';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END
$test$;
RESET ROLE;

DO $test$
BEGIN
 IF (
  SELECT count(*) FROM public.project_audit_events WHERE entity_table='project_actions'
   AND entity_id='eee00000-0000-0000-0000-000000000001' AND project_id IS NULL
   AND action='update' AND actor_user_id='aaa00000-0000-0000-0000-000000000001'
   AND before_data->>'owner_employee_id' IS NULL
   AND after_data->>'owner_employee_id'='fff00000-0000-0000-0000-000000000001'
 )<>1 OR NOT EXISTS (
  SELECT 1 FROM public.project_actions WHERE id='eee00000-0000-0000-0000-000000000001'
   AND project_id IS NULL AND origin_id='ccc00000-0000-0000-0000-000000000001'
   AND source_entity_type='audit_response' AND status='todo' AND owner_name='Alice SYNTHETIQUE'
 ) THEN RAISE EXCEPTION 'Assignment modified the source, changed status or duplicated the canonical journal event'; END IF;
 IF has_function_privilege('anon','public.p6one_hr_audit_action_owner_choices(uuid,uuid,uuid,text)','execute')
  OR has_function_privilege('service_role','public.p6one_hr_audit_action_assign(uuid,uuid,uuid,timestamptz,uuid)','execute')
 THEN RAISE EXCEPTION 'Unexpected owner command privilege'; END IF;
END
$test$;
