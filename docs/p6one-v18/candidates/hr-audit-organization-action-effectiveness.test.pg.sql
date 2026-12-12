-- Run after the isolated HR ACT implementation fixture and effectiveness install.
-- A project corrective action handled by another workflow retains its previous transition rules.
INSERT INTO public.project_actions (id,organization_id,project_id,action_category,action_type,status,source_entity_type,source_entity_id,origin_type,origin_id)
 VALUES ('eee00000-0000-0000-0000-000000000022','bbb00000-0000-0000-0000-000000000001',
 'ddd00000-0000-0000-0000-000000000001','corrective','corrective','todo','nonconformity',
 'eee00000-0000-0000-0000-000000000023','nonconformity','eee00000-0000-0000-0000-000000000023');
UPDATE public.project_actions SET status='done' WHERE id='eee00000-0000-0000-0000-000000000022';

SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',false);
DO $test$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000001';
 action_id uuid := 'eee00000-0000-0000-0000-000000000001';
 snapshot jsonb;
 decision jsonb;
 rev timestamptz;
BEGIN
 snapshot:=public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id);
 rev:=(snapshot->>'updatedAt')::timestamptz;
 IF snapshot->>'canReview' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Implementer offered self-review'; END IF;
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id,rev,CURRENT_DATE,'effective','');
  RAISE EXCEPTION 'Implementer unexpectedly decided effectiveness';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}',true);
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id);
  RAISE EXCEPTION 'Actor without APPROVE accessed review projection';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 PERFORM set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal2"}',true);
 IF public.p6one_hr_audit_actions_read(tenant,audit)->'actions'->0->>'canReview' IS DISTINCT FROM 'true'
 OR public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id)->>'result' IS DISTINCT FROM 'Résultat synthétique'
 THEN RAISE EXCEPTION 'Independent reviewer cannot read the exact implementation'; END IF;
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id,rev-interval '1 second',CURRENT_DATE,'effective','');
  RAISE EXCEPTION 'Stale review succeeded';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id,rev,CURRENT_DATE-1,'effective','');
  RAISE EXCEPTION 'Review before implementation succeeded';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness('bbb00000-0000-0000-0000-000000000002',audit,action_id);
  RAISE EXCEPTION 'Review exposed another tenant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6one_hr_audit_action_effectiveness(tenant,audit,'eee00000-0000-0000-0000-000000000022');
  RAISE EXCEPTION 'Review exposed a project action';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 decision:=public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id,rev,CURRENT_DATE,'ineffective','Contrôle incomplet');
 IF decision->>'status' IS DISTINCT FROM 'done' OR decision->>'effectiveness' IS DISTINCT FROM 'ineffective'
 THEN RAISE EXCEPTION 'An ineffective decision closed the action'; END IF;
 decision:=public.p6one_hr_audit_action_effectiveness(tenant,audit,action_id,(decision->>'updatedAt')::timestamptz,CURRENT_DATE,'effective','Revue synthétique');
 IF decision->>'status' IS DISTINCT FROM 'closed' OR decision->>'effectiveness' IS DISTINCT FROM 'effective'
 THEN RAISE EXCEPTION 'The independent effective decision did not close the action'; END IF;
END
$test$;
RESET ROLE;

DO $stored$
BEGIN
 IF NOT EXISTS (SELECT FROM public.project_actions WHERE id='eee00000-0000-0000-0000-000000000001'
  AND project_id IS NULL AND closure_validated AND closure_validated_by='aaa00000-0000-0000-0000-000000000005'
  AND proof_reference='GED-A02' AND actual_result='Résultat synthétique')
 OR NOT EXISTS (SELECT FROM public.project_actions WHERE id='eee00000-0000-0000-0000-000000000022' AND status='done')
 OR NOT EXISTS (SELECT FROM public.project_audit_events WHERE entity_id='eee00000-0000-0000-0000-000000000001'
  AND actor_user_id='aaa00000-0000-0000-0000-000000000005' AND after_data->>'status'='closed')
 THEN RAISE EXCEPTION 'Canonical audit or non-regression check failed'; END IF;
END
$stored$;
