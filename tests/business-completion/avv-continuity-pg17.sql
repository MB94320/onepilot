-- Isolated acquired QA clone only; every test write is rolled back.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;
END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;
 RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING';END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';other_tenant uuid:='a5700000-0000-4000-8000-000000000002';
 opportunity uuid:='bb6ac86e-87de-4c5f-82b4-a3042992d92f';owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';external_user uuid;
 requirement p6one_delivery.business_requirements%ROWTYPE;request uuid:=gen_random_uuid();payload jsonb;result jsonb;detail jsonb;
BEGIN
 SELECT user_id INTO external_user FROM public.organization_members WHERE organization_id=tenant AND role='external' AND status='active' LIMIT 1;
 SELECT * INTO requirement FROM p6one_delivery.business_requirements WHERE opportunity_id=opportunity ORDER BY code LIMIT 1;
 IF external_user IS NULL OR requirement.id IS NULL THEN RAISE EXCEPTION 'ACQUIRED_FIXTURES_REQUIRED';END IF;
 IF has_function_privilege('anon','public.p6_avv_detail(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.p6_avv_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE')
 OR has_table_privilege('authenticated','p6one_delivery.business_requirements','SELECT') THEN RAISE EXCEPTION 'PUBLIC_ACCESS_LEAK';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 detail:=public.p6_avv_detail(tenant,opportunity);
 IF NOT (detail->>'canWrite')::boolean OR jsonb_array_length(detail->'requirements')<>4 OR jsonb_array_length(detail->'risks')<>2 OR jsonb_array_length(detail->'needs')<>1 THEN RAISE EXCEPTION 'OWNER_CANONICAL_READ_FAILED';END IF;
 IF EXISTS(SELECT 1 FROM public.project_risks WHERE source_opportunity_id=opportunity) OR EXISTS(SELECT 1 FROM public.project_skill_requirements WHERE source_opportunity_id=opportunity) THEN RAISE EXCEPTION 'DIRECT_PREPROJECT_PROJECTION_LEAK';END IF;
 payload:=jsonb_build_object('id',requirement.id,'revision',requirement.revision,'title',requirement.title,'description',requirement.description,'acceptanceCriteria',requirement.acceptance_criteria,'sourceReference',requirement.source_reference);
 result:=public.p6_avv_command(tenant,'SAVE_AVV_REQUIREMENT',request,opportunity,payload,'Assertion transactionnelle isolée');
 IF (result->>'revision')::integer<>requirement.revision+1 THEN RAISE EXCEPTION 'REVISION_FAILED';END IF;
 IF public.p6_avv_command(tenant,'SAVE_AVV_REQUIREMENT',request,opportunity,payload,'Assertion transactionnelle isolée')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_avv_command(%L,''SAVE_AVV_REQUIREMENT'',gen_random_uuid(),%L,%L,''Révision obsolète'')',tenant,opportunity,payload::text),'AVV_STALE_REVISION');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_avv_command(%L,''SAVE_AVV_REQUIREMENT'',%L,%L,%L,''Motif différent'')',tenant,request,opportunity,payload::text),'IDEMPOTENCY_CONFLICT');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_avv_detail(%L,%L)',other_tenant,opportunity),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_avv_command(%L,''SAVE_AVV_REQUIREMENT'',gen_random_uuid(),%L,%L,''Cross tenant'')',other_tenant,opportunity,payload::text),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_avv_command(%L,''SAVE_AVV_REQUIREMENT'',gen_random_uuid(),%L,%L,''Substitution'')',tenant,opportunity,(payload||'{"organization_id":"injected"}'::jsonb)::text),'VALIDATION_ERROR');
 RESET ROLE;
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=opportunity AND metadata->>'request_id'=request::text)<>1 THEN RAISE EXCEPTION 'AUDIT_DUPLICATE';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE metadata->>'request_id'=request::text AND actor_user_id=owner_user AND metadata->'before'->>'revision'=requirement.revision::text AND metadata->'after'->>'revision'=(requirement.revision+1)::text AND occurred_at IS NOT NULL) THEN RAISE EXCEPTION 'AUDIT_INCOMPLETE';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',external_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_avv_command(%L,''SAVE_AVV_REQUIREMENT'',gen_random_uuid(),%L,%L,''Sans droit'')',tenant,opportunity,payload::text),'ROLE_DENIED');
 RESET ROLE;
 RAISE NOTICE 'AVV_CANONICAL_CONTINUITY_SECURITY_PG17_6_PASS';
END $$;
ROLLBACK;
