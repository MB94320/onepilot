BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';other_tenant uuid:='a5700000-0000-4000-8000-000000000002';
 owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';member_user uuid:='adec97e4-64d0-4de1-83bc-d53a00c3747f';external_user uuid:='15100175-5ce3-4e72-bd54-d4f9edf5f21f';
 version_ref uuid:='b83a10b9-7935-4089-890d-a2e45b347caf';quote_ref uuid:='77ee3691-9f45-4052-b48a-1a449d25ea92';
 request uuid:=gen_random_uuid();payload jsonb;result jsonb;accepted jsonb;model jsonb;source_before jsonb;
BEGIN
 SELECT to_jsonb(v) INTO source_before FROM p6one_delivery.ptf_versions v WHERE id=version_ref;
 IF source_before->>'status'<>'APPROVED' THEN RAISE EXCEPTION 'ACQUIRED_FIXTURE_REQUIRED';END IF;
 IF has_table_privilege('authenticated','p6one_delivery.ptf_client_events','SELECT') OR has_table_privilege('authenticated','p6one_delivery.ptf_client_events','INSERT')
 OR has_function_privilege('anon','public.p6_ptf_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE')
 OR has_function_privilege('authenticated','p6one_delivery.ptf_client_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'DIRECT_ACCESS_LEAK';END IF;
 payload:=jsonb_build_object('eventType','ACCEPTED','eventDate',current_date::text,'evidenceMode','QA_FIXTURE','evidenceReference','QA-TRANSACTION-PTF-V2','isFixture',true,'comment','QA transactionnelle, aucun accord externe');
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',gen_random_uuid(),%L,%L,''Assertion'')',tenant,version_ref,payload::text),'PTF_CLIENT_TRANSMISSION_REQUIRED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',gen_random_uuid(),%L,%L,''Assertion'')',other_tenant,version_ref,payload::text),'TENANT_DENIED');
 payload:=payload||'{"eventType":"TRANSMITTED"}'::jsonb;
 result:=public.p6_ptf_command(tenant,'RECORD_PTF_CLIENT_EVENT',request,version_ref,payload,'Remise QA transactionnelle');
 IF public.p6_ptf_command(tenant,'RECORD_PTF_CLIENT_EVENT',request,version_ref,payload,'Remise QA transactionnelle')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',%L,%L,%L,''Autre motif'')',tenant,request,version_ref,payload::text),'IDEMPOTENCY_CONFLICT');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',gen_random_uuid(),%L,%L,''Injection'')',tenant,version_ref,(payload||jsonb_build_object('clientId',other_tenant))::text),'VALIDATION_ERROR');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',gen_random_uuid(),%L,%L,''Future'')',tenant,version_ref,(payload||jsonb_build_object('eventDate',(current_date+1)::text))::text),'PTF_CLIENT_DATE_INVALID');
 payload:=payload||'{"eventType":"ACCEPTED"}'::jsonb;
 accepted:=public.p6_ptf_command(tenant,'RECORD_PTF_CLIENT_EVENT',gen_random_uuid(),version_ref,payload,'Acceptation QA transactionnelle');
 model:=public.p6_ptf_detail(tenant,quote_ref);
 IF jsonb_array_length(model->'clientEvents')<>2 OR NOT (accepted->>'isFixture')::boolean THEN RAISE EXCEPTION 'EVENT_READ_OR_FIXTURE_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',gen_random_uuid(),%L,%L,''Remplacer decision'')',tenant,version_ref,payload::text),'PTF_CLIENT_TRANSMISSION_REQUIRED');
 PERFORM pg_temp.expect_deny('SELECT * FROM p6one_delivery.ptf_client_events','permission denied');
 RESET ROLE;
 IF (SELECT to_jsonb(v) FROM p6one_delivery.ptf_versions v WHERE id=version_ref)<>source_before THEN RAISE EXCEPTION 'APPROVED_SOURCE_CHANGED';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=(accepted->>'id')::uuid AND actor_user_id=owner_user AND metadata->'event'->>'ptf_version_id'=version_ref::text AND metadata->'event'->>'client_id'='f529c803-c8aa-4191-a3a1-79d990891055' AND occurred_at IS NOT NULL) THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
 PERFORM pg_temp.expect_deny(format('UPDATE p6one_delivery.ptf_client_events SET comment=''Rewrite'' WHERE id=%L',accepted->>'id'),'IMMUTABLE_CLIENT_DECISION');
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_command(%L,''RECORD_PTF_CLIENT_EVENT'',gen_random_uuid(),%L,%L,''Sans APPROVE'')',tenant,version_ref,payload::text),'ROLE_DENIED');
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',external_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_ptf_detail(%L,%L)',tenant,quote_ref),'ROLE_DENIED');
 RESET ROLE;
 RAISE NOTICE 'PTF_CLIENT_EVENT_PG17_6_SECURITY_IMMUTABILITY_AUDIT_PASS';
END $$;
ROLLBACK;
