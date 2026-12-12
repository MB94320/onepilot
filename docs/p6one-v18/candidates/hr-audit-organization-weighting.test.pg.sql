-- Requires the isolated HR organization audit/response fixture and the weighting candidate.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
DO $test$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000022';
 prior uuid := 'ccc00000-0000-0000-0000-000000000001';
 legacy jsonb := public.p6one_hr_audit_read(tenant,prior);
 defaults jsonb;
 weighted jsonb;
 result jsonb;
 attempt jsonb;
 questions jsonb;
BEGIN
 defaults:=public.p6one_hr_audit_create(tenant,'ccc00000-0000-0000-0000-000000000023','Unchanged defaults',CURRENT_DATE,NULL);
 weighted:=public.p6one_hr_audit_create_with_weights(tenant,audit,'Weighted audit',CURRENT_DATE,NULL,'{"RH-A01":3,"RH-A03":2}');
 questions:=weighted->'template'->'questions';
 IF weighted#>>'{template,version}' IS DISTINCT FROM '1'
 OR weighted#>>'{template,weighting,id}' IS DISTINCT FROM audit::text
 OR weighted#>>'{template,weighting,configuredBy}' IS DISTINCT FROM 'aaa00000-0000-0000-0000-000000000001'
 OR weighted#>>'{template,weighting,configuredAt}' IS NULL
 OR weighted#>>'{template,weighting,revision}' IS DISTINCT FROM '1'
 OR weighted#>'{template,weighting,overrides}' IS DISTINCT FROM '{"RH-A01":3,"RH-A03":2}'::jsonb
 OR jsonb_array_length(questions) <> 40 OR jsonb_array_length(weighted#>'{template,themes}') <> 8
 OR questions->0->>'id' IS DISTINCT FROM legacy#>>'{template,questions,0,id}'
 OR questions->0->>'weight' IS DISTINCT FROM '3' OR questions->2->>'weight' IS DISTINCT FROM '2'
 OR legacy IS DISTINCT FROM public.p6one_hr_audit_read(tenant,prior)
 OR defaults#>'{template,weighting}' IS NOT NULL OR (defaults#>>'{template,questions,0,weight}')::numeric IS DISTINCT FROM 1
 OR weighted IS DISTINCT FROM public.p6one_hr_audit_create_with_weights(tenant,audit,'Weighted audit',CURRENT_DATE,NULL,'{"RH-A03":2,"RH-A01":3}')
 THEN RAISE EXCEPTION 'Frozen snapshot or default reference mismatch'; END IF;

 BEGIN
  PERFORM public.p6one_hr_audit_create_with_weights(tenant,audit,'Weighted audit',CURRENT_DATE,NULL,'{"RH-A01":1}');
  RAISE EXCEPTION 'Different configuration overwrote a sealed audit';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 FOR attempt IN SELECT value FROM jsonb_array_elements('[{"RH-A01":4},{"RH-A41":1},{"RH-A01":1.5},{"RH-A01":"2"},[]]') LOOP
  BEGIN
   PERFORM public.p6one_hr_audit_create_with_weights(tenant,'ccc00000-0000-0000-0000-000000000024','Invalid',CURRENT_DATE,NULL,attempt);
   RAISE EXCEPTION 'Invalid weight accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 END LOOP;

 BEGIN
  PERFORM public.p6one_hr_audit_create_with_weights('bbb00000-0000-0000-0000-000000000002',audit,'Another tenant',CURRENT_DATE,NULL,'{"RH-A01":2}');
  RAISE EXCEPTION 'Another tenant accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 result:=public.p6one_hr_audit_responses_save(tenant,audit,jsonb_build_array(
  jsonb_build_object('questionId',questions->0->>'id','revision',0,'answer','yes','evidence','R01'),
  jsonb_build_object('questionId',questions->1->>'id','revision',0,'answer','no','finding','Gap'),
  jsonb_build_object('questionId',questions->2->>'id','revision',0,'answer','na','comment','Out of scope')
 ));
 IF (result#>>'{assessment,provisionalScore}')::numeric IS DISTINCT FROM 75
 OR result#>>'{assessment,score}' IS NOT NULL
 OR result#>>'{assessment,applicable}' IS DISTINCT FROM '39'
 OR weighted->'template' IS DISTINCT FROM public.p6one_hr_audit_read(tenant,audit)->'template'
 THEN RAISE EXCEPTION 'Frozen weighting or NA coverage was ignored'; END IF;

 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}',true);
 BEGIN
  PERFORM public.p6one_hr_audit_create_with_weights(tenant,'ccc00000-0000-0000-0000-000000000024','Reader',CURRENT_DATE,NULL,'{"RH-A01":2}');
  RAISE EXCEPTION 'Reader configured weights';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}',true);
 BEGIN
  PERFORM public.p6one_hr_audit_create_with_weights(tenant,'ccc00000-0000-0000-0000-000000000024','AAL1',CURRENT_DATE,NULL,'{"RH-A01":2}');
  RAISE EXCEPTION 'AAL1 configured weights';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$test$;
RESET ROLE;

DO $frozen$
DECLARE audit uuid := 'ccc00000-0000-0000-0000-000000000022';
BEGIN
 IF NOT EXISTS (SELECT FROM public.project_audit_events WHERE entity_id=audit AND action='insert'
  AND actor_user_id='aaa00000-0000-0000-0000-000000000001'
  AND after_data#>>'{template_snapshot,weighting,id}'=audit::text)
 THEN RAISE EXCEPTION 'Audit event omitted the configuration'; END IF;

 BEGIN
  UPDATE public.project_audits SET template_snapshot=jsonb_set(template_snapshot,'{questions,0,weight}','2')
   WHERE id=audit;
  RAISE EXCEPTION 'QMS accepted mutation after capture';
 EXCEPTION WHEN raise_exception THEN
  IF sqlerrm<>'AUDIT_TEMPLATE_IMMUTABLE' THEN RAISE; END IF;
 END;

 IF EXISTS (SELECT FROM public.project_audits WHERE id='ccc00000-0000-0000-0000-000000000024')
 OR has_function_privilege('anon','public.p6one_hr_audit_create_with_weights(uuid,uuid,text,date,text,jsonb)','execute')
 OR has_function_privilege('authenticated','p6one_delivery.hr_audit_weighting(jsonb,uuid,uuid,jsonb,text)','execute')
 THEN RAISE EXCEPTION 'Aborted operation or function privileges leaked'; END IF;
END
$frozen$;

-- Exercise the common trigger directly from the privileged test harness. Production RLS
-- still prevents such writes for authenticated. The synthetic JWT retains normal business guards.
DO $direct$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000025';
BEGIN
 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}',true);
 BEGIN
  INSERT INTO public.project_audits(id,organization_id,audit_number,audit_type,audit_date,audit_title,status,
   workflow_stage,template_id,template_version,template_snapshot)
  VALUES(audit,tenant,'AUD-DIRECT-TARGET','internal',CURRENT_DATE,'Direct test','planned',
   'planned','P6ONE_HR_AUDIT',1,'{"weightOverridesInput":{"RH-A01":3}}');
  RAISE EXCEPTION 'Quality writer without Reporting configured weights through the trigger';
 EXCEPTION WHEN insufficient_privilege THEN
  IF sqlerrm<>'HR_AUDIT_ACCESS_DENIED' THEN RAISE; END IF;
 END;
END
$direct$;

-- Create an old draft without a snapshot in the isolated fixture only.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
SELECT public.p6one_hr_audit_create('bbb00000-0000-0000-0000-000000000001','ccc00000-0000-0000-0000-000000000026',
 'Old draft without snapshot',CURRENT_DATE,NULL)->>'id';
RESET ROLE;
ALTER TABLE public.project_audits DISABLE TRIGGER USER;
UPDATE public.project_audits SET template_snapshot=NULL WHERE id='ccc00000-0000-0000-0000-000000000026';
ALTER TABLE public.project_audits ENABLE TRIGGER USER;

DO $late$
DECLARE
 audit uuid := 'ccc00000-0000-0000-0000-000000000026';
 snapshot jsonb;
BEGIN
 BEGIN
  UPDATE public.project_audits SET template_snapshot='{"weightOverridesInput":{"RH-A01":2}}' WHERE id=audit;
  RAISE EXCEPTION 'A late configuration was accepted';
 EXCEPTION WHEN insufficient_privilege THEN
  IF sqlerrm<>'HR_AUDIT_WEIGHTS_INSERT_ONLY' THEN RAISE; END IF;
 END;
 SELECT template_snapshot INTO snapshot FROM public.project_audits WHERE id=audit;
 IF snapshot IS NOT NULL THEN RAISE EXCEPTION 'Rejected setup mutated the old draft'; END IF;

 UPDATE public.project_audits SET template_snapshot='{"weightOverridesInput":{}}' WHERE id=audit
  RETURNING template_snapshot INTO snapshot;
 IF snapshot IS NULL OR snapshot ? 'weighting' OR (snapshot#>>'{questions,0,weight}')::numeric IS DISTINCT FROM 1
 THEN RAISE EXCEPTION 'Legacy default snapshot capture did not survive the insert-only rule'; END IF;
END
$late$;
