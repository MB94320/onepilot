BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';
 ptf uuid:='b83a10b9-7935-4089-890d-a2e45b347caf';ord uuid:='47ddaced-6b0d-4245-b616-fa49b0bafa8f';
 payload jsonb;event_payload jsonb;acceptance jsonb;result jsonb;before_history jsonb;new_id uuid;
BEGIN
 SELECT jsonb_agg(to_jsonb(v) ORDER BY version) INTO before_history FROM p6one_delivery.order_versions v WHERE order_id=ord;
 SELECT jsonb_build_object('costingVersionId',costing_version_id,'lines',lines,'scope',scope,'commercialTerms',commercial_terms) INTO payload FROM p6one_delivery.order_versions WHERE order_id=ord ORDER BY version DESC LIMIT 1;
 event_payload:=jsonb_build_object('eventType','TRANSMITTED','eventDate',current_date::text,'evidenceMode','QA_FIXTURE','evidenceReference','QA-ORDER-LINK-TRANSACTION','isFixture',true,'comment','QA transactionnelle aucun accord réel');
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_business_command(%L,''CREATE_ORDER_VERSION'',gen_random_uuid(),%L,%L,''Avant acceptation'')',tenant,ord,payload::text),'PTF_CLIENT_ACCEPTANCE_REQUIRED');
 PERFORM public.p6_ptf_command(tenant,'RECORD_PTF_CLIENT_EVENT',gen_random_uuid(),ptf,event_payload,'Remise transactionnelle QA');
 event_payload:=event_payload||'{"eventType":"ACCEPTED"}'::jsonb;
 acceptance:=public.p6_ptf_command(tenant,'RECORD_PTF_CLIENT_EVENT',gen_random_uuid(),ptf,event_payload,'Acceptation transactionnelle QA');
 result:=public.p6_business_command(tenant,'CREATE_ORDER_VERSION',gen_random_uuid(),ord,payload,'Après acceptation QA');new_id:=(result->>'id')::uuid;
 PERFORM public.p6_business_command(tenant,'PUBLISH_ORDER_VERSION',gen_random_uuid(),new_id,'{}','Publication QA liée');
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM p6one_delivery.order_versions WHERE id=new_id AND ptf_version_id=ptf AND ptf_client_event_id=(acceptance->>'id')::uuid AND created_at>=(SELECT recorded_at FROM p6one_delivery.ptf_client_events WHERE id=(acceptance->>'id')::uuid)) THEN RAISE EXCEPTION 'ORDER_BEFORE_ACCEPTANCE_OR_LINK_MISSING';END IF;
 IF (SELECT jsonb_agg(to_jsonb(v) ORDER BY version) FROM p6one_delivery.order_versions v WHERE order_id=ord AND id<>new_id)<>before_history THEN RAISE EXCEPTION 'HISTORICAL_ORDER_CHANGED';END IF;
 RAISE NOTICE 'ORDER_AFTER_PTF_ACCEPTANCE_PG17_6_LINK_HISTORY_PASS';
END $$;
ROLLBACK;
