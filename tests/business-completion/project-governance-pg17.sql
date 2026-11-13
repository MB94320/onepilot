-- New governance delta only; acquired business data is never rewritten by this test.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;
END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;
 RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';other_tenant uuid:='a5700000-0000-4000-8000-000000000002';
 project_ref uuid:='7414c12d-a00e-4450-821f-7f09455b868e';owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';external_user uuid;
 person uuid:='a6d00000-0000-4000-8000-000000000001';task_ref uuid:='9180e246-9e5e-4590-8f01-e8c3685f10c9';request uuid:=gen_random_uuid();
 content jsonb;payload jsonb;result jsonb;detail jsonb;record_ref uuid;revision_ref uuid;doc_ref uuid;before_validated jsonb;
BEGIN
 SELECT user_id INTO external_user FROM public.organization_members WHERE organization_id=tenant AND role='external' AND status='active' LIMIT 1;
 IF external_user IS NULL THEN RAISE EXCEPTION 'ACQUIRED_FIXTURES_REQUIRED';END IF;
 IF has_function_privilege('anon','public.p6_project_record_detail(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE')
 OR has_table_privilege('authenticated','p6one_delivery.project_governance_versions','SELECT') THEN RAISE EXCEPTION 'PUBLIC_ACCESS_LEAK';END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='p6one_delivery.project_governance_versions'::regclass) THEN RAISE EXCEPTION 'RLS_REQUIRED';END IF;
 IF EXISTS(SELECT 1 FROM pg_proc WHERE oid IN ('public.p6_project_record_detail(uuid,uuid)'::regprocedure,'public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure) AND prosecdef) THEN RAISE EXCEPTION 'PUBLIC_DEFINER';END IF;
 content:=jsonb_build_object('title','Assertion QA transactionnelle','date','2026-10-12','objectives','Vérifier le delta uniquement','decisions','Aucune décision métier persistante',
 'participants',jsonb_build_array(person),'obs',jsonb_build_array(jsonb_build_object('employeeId',person,'role','Chef de projet')),
 'raci',jsonb_build_array(jsonb_build_object('taskId',task_ref,'responsibleId',person,'accountableId',person,'consultedIds','[]'::jsonb,'informedIds','[]'::jsonb)),'actionIds','[]'::jsonb);
 payload:=jsonb_build_object('kind','KOM','content',content);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 detail:=public.p6_project_record_detail(tenant,project_ref);
 IF NOT (detail->>'canWrite')::boolean OR jsonb_array_length(detail->'currentSnapshot'->'tasks')<>4 THEN RAISE EXCEPTION 'OWNER_CANONICAL_READ_FAILED';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(detail->'people')e WHERE EXISTS(SELECT 1 FROM jsonb_object_keys(e)k WHERE k NOT IN ('id','name'))) THEN RAISE EXCEPTION 'HR_FIELD_LEAK';END IF;
 result:=public.p6_project_record_command(tenant,'CREATE_PROJECT_RECORD',request,project_ref,payload,'Assertion isolée');record_ref:=(result->>'id')::uuid;
 IF public.p6_project_record_command(tenant,'CREATE_PROJECT_RECORD',request,project_ref,payload,'Assertion isolée')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''CREATE_PROJECT_RECORD'',%L,%L,%L,''Autre motif'')',tenant,request,project_ref,payload::text),'IDEMPOTENCY_CONFLICT');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''SAVE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Révision périmée'')',tenant,record_ref,jsonb_build_object('revision',2,'content',content)::text),'GOVERNANCE_STALE_REVISION');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''SAVE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Référence étrangère'')',tenant,record_ref,jsonb_build_object('revision',1,'content',content||jsonb_build_object('participants',jsonb_build_array('00000000-0000-4000-8000-000000000999')))::text),'GOVERNANCE_LINK_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''SAVE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Champ injecté'')',tenant,record_ref,jsonb_build_object('revision',1,'content',content||'{"salary":"injected"}'::jsonb)::text),'INVALID_GOVERNANCE_CONTENT');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_detail(%L,%L)',other_tenant,project_ref),'TENANT_DENIED');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''CREATE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Cross tenant'')',other_tenant,project_ref,payload::text),'TENANT_DENIED');
 result:=public.p6_project_record_command(tenant,'VALIDATE_PROJECT_RECORD',gen_random_uuid(),record_ref,'{"revision":1}','Validation test');
 RESET ROLE;
 SELECT to_jsonb(v),document_id INTO before_validated,doc_ref FROM p6one_delivery.project_governance_versions v WHERE id=record_ref;
 IF before_validated->>'status'<>'VALIDATED' OR before_validated->>'validated_by'<>owner_user::text OR before_validated->>'validated_at' IS NULL THEN RAISE EXCEPTION 'REAL_VALIDATION_REQUIRED';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.document_versions WHERE id=record_ref AND document_id=doc_ref AND metadata->>'projectId'=project_ref::text) THEN RAISE EXCEPTION 'DOCUMENT_CANONICAL_LINK_MISSING';END IF;
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''SAVE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Écrasement interdit'')',tenant,record_ref,jsonb_build_object('revision',2,'content',content)::text),'GOVERNANCE_IMMUTABLE_REVISE');
 result:=public.p6_project_record_command(tenant,'REVISE_PROJECT_RECORD',gen_random_uuid(),record_ref,'{}','Révision test');revision_ref:=(result->>'id')::uuid;
 RESET ROLE;
 IF (SELECT to_jsonb(v) FROM p6one_delivery.project_governance_versions v WHERE id=record_ref)<>before_validated THEN RAISE EXCEPTION 'OLD_VERSION_CHANGED';END IF;
 IF NOT EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions WHERE id=revision_ref AND document_id=doc_ref AND version=2 AND status='DRAFT' AND validated_by IS NULL AND source_version_id=record_ref) THEN RAISE EXCEPTION 'REVISION_SIGNATURE_COPY';END IF;
 IF (SELECT count(*) FROM public.canonical_audit_events WHERE target_id=record_ref AND metadata->>'requestId'=request::text)<>1 THEN RAISE EXCEPTION 'AUDIT_DUPLICATE';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=record_ref AND actor_user_id=owner_user AND action_key='VALIDATE_PROJECT_RECORD' AND metadata->'before'->>'status'='DRAFT' AND metadata->'after'->>'status'='VALIDATED' AND occurred_at IS NOT NULL) THEN RAISE EXCEPTION 'AUDIT_INCOMPLETE';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',external_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''CREATE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Sans droit'')',tenant,project_ref,payload::text),'ROLE_DENIED');
 RESET ROLE;
 RAISE NOTICE 'PROJECT_GOVERNANCE_PG17_6_SECURITY_VERSIONING_AUDIT_PASS';
END $$;
ROLLBACK;
