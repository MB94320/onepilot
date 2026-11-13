BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';gate uuid:='b80ce0d3-c914-449b-ab39-a1f44d1fd1fd';
 owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';member_user uuid:='adec97e4-64d0-4de1-83bc-d53a00c3747f';request uuid:=gen_random_uuid();outcome jsonb;fixture uuid;template uuid;answers jsonb;
BEGIN
 IF (SELECT decision FROM p6one_delivery.gate_reviews WHERE id=gate) IS NOT NULL THEN RAISE EXCEPTION 'UNDECIDED_CURRENT_REVIEW_REQUIRED';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''DECIDE_GATE'',gen_random_uuid(),%L,''{"decision":"CONDITIONAL_GO"}'',''Sans APPROVE'')',tenant,gate),'ROLE_DENIED');
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''DECIDE_GATE'',gen_random_uuid(),%L,''{"decision":"CONDITIONAL_GO"}'',''Cross tenant'')','a5700000-0000-4000-8000-000000000002',gate),'TENANT_DENIED');
 outcome:=public.p6_business_command(tenant,'DECIDE_GATE',request,gate,'{"decision":"CONDITIONAL_GO"}','QA prudence : trois réserves conservées');
 IF public.p6_business_command(tenant,'DECIDE_GATE',request,gate,'{"decision":"CONDITIONAL_GO"}','QA prudence : trois réserves conservées')<>outcome THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''DECIDE_GATE'',gen_random_uuid(),%L,''{"decision":"GO"}'',''Rewrite conditionnel'')',tenant,gate),'IMMUTABLE_DECISION');
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE id=gate AND decision='CONDITIONAL_GO' AND waiver=false AND reviewer_id=owner_user) OR p6one_delivery.gate_approved(tenant,'project',project,'LAUNCH') THEN RAISE EXCEPTION 'OLD_GO_BYPASSED_NEW_CONDITIONS';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=gate AND actor_user_id=owner_user AND action_key='DECIDE_GATE' AND metadata->>'reason'='QA prudence : trois réserves conservées') THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
 -- Two minimal undecided fixtures test upward escalation and critical blocking.
 SELECT id INTO template FROM p6one_delivery.gate_templates WHERE kind='LAUNCH' ORDER BY version DESC LIMIT 1;
 INSERT INTO p6one_delivery.gate_reviews(organization_id,template_id,target_type,target_id,owner_id,criteria,answers)
 SELECT tenant,template,'project',project,owner_user,'[{"key":"essential","label":"Essentiel","weight":70,"mandatory":true,"critical":true},{"key":"reserve","label":"Réserve","weight":30,"mandatory":true,"critical":false}]','[{"key":"essential","result":"OK","evidence":"QA source"},{"key":"reserve","result":"KO","comment":"Réserve ouverte"}]' RETURNING id INTO fixture;
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''DECIDE_GATE'',gen_random_uuid(),%L,''{"decision":"GO"}'',''Escalade non autorisée'')',tenant,fixture),'OVERRIDE_REQUIRED');
 RESET ROLE;
 UPDATE p6one_delivery.gate_reviews SET answers='[{"key":"essential","result":"KO","comment":"Critique non résolu"},{"key":"reserve","result":"OK","evidence":"QA source"}]' WHERE id=fixture;
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''DECIDE_GATE'',gen_random_uuid(),%L,''{"decision":"CONDITIONAL_GO"}'',''Contourner critique'')',tenant,fixture),'CRITICAL_BLOCKER');
 RESET ROLE;
 RAISE NOTICE 'CONSERVATIVE_GATES_PG17_6_PERMISSIONS_PRUDENCE_NO_BYPASS_PASS';
END $$;
ROLLBACK;
