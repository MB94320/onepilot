BEGIN;
DO $$ BEGIN IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY';END IF;END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q;EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN;ELSE RAISE;END IF;END;RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code;END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';actor uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';member_user uuid:='adec97e4-64d0-4de1-83bc-d53a00c3747f';
 content jsonb;payload jsonb;request uuid:=gen_random_uuid();result jsonb;baseline uuid;new_version uuid;frozen jsonb;source_snapshot jsonb;before_records jsonb;
BEGIN
 SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.id),'[]') INTO before_records FROM p6one_delivery.project_governance_versions v WHERE project_id=project AND status='VALIDATED';
 SELECT v.content||jsonb_build_object('title','QA Baseline transactionnelle','date',current_date::text,'decisions','QA référence sous conditions ACT2/3/4, pas un GO de livraison') INTO content FROM p6one_delivery.project_governance_versions v WHERE v.project_id=project AND v.kind='RDL' AND v.version=2;
 payload:=jsonb_build_object('kind','BASELINE','content',content);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''CREATE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Cross tenant'')','a5700000-0000-4000-8000-000000000002',project,payload::text),'TENANT_DENIED');
 result:=public.p6_project_record_command(tenant,'CREATE_PROJECT_RECORD',request,project,payload,'QA baseline transactionnelle');baseline:=(result->>'id')::uuid;
 IF public.p6_project_record_command(tenant,'CREATE_PROJECT_RECORD',request,project,payload,'QA baseline transactionnelle')<>result THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 RESET ROLE;
 SELECT snapshot INTO source_snapshot FROM p6one_delivery.project_governance_versions WHERE id=baseline;
 IF jsonb_array_length(source_snapshot->'tasks')<>4 OR jsonb_array_length(source_snapshot->'staffing')<>9 OR jsonb_array_length(source_snapshot->'milestones')<>4 OR jsonb_array_length(source_snapshot->'deliverables')<>4 OR jsonb_array_length(source_snapshot->'dependencies')<>4 OR jsonb_array_length(source_snapshot->'requirements')<>4 THEN RAISE EXCEPTION 'BASELINE_SOURCE_COVERAGE_MISSING';END IF;
 IF (SELECT sum((s->>'hours')::numeric) FROM jsonb_array_elements(source_snapshot->'staffing')s)<>800 OR source_snapshot->'launchReview'->>'decision'<>'CONDITIONAL_GO' THEN RAISE EXCEPTION 'BASELINE_LOAD_OR_CONDITIONS_LOST';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(source_snapshot->'staffing')s WHERE s ?| ARRAY['salary','planned_hourly_cost','planned_daily_cost','planned_daily_rate','margin_rate']) THEN RAISE EXCEPTION 'RESOURCE_PRIVATE_COST_LEAK';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(source_snapshot->'deliverables')d WHERE d->>'id'='312b2863-fd21-4a59-a219-62a0da0a7de2' AND d->>'replannedDate'='2027-02-26' AND d->>'plannedDate'='2027-03-12') THEN RAISE EXCEPTION 'D2_CURRENT_OR_HISTORY_LOST';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',member_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''VALIDATE_PROJECT_RECORD'',gen_random_uuid(),%L,''{"revision":1}'',''Sans APPROVE'')',tenant,baseline),'ROLE_DENIED');
 RESET ROLE;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 PERFORM public.p6_project_record_command(tenant,'VALIDATE_PROJECT_RECORD',gen_random_uuid(),baseline,'{"revision":1}','QA validation de référence conditionnée');
 PERFORM pg_temp.expect_deny(format('SELECT public.p6_project_record_command(%L,''SAVE_PROJECT_RECORD'',gen_random_uuid(),%L,%L,''Rewrite'')',tenant,baseline,jsonb_build_object('revision',2,'content',content)::text),'GOVERNANCE_IMMUTABLE_REVISE');
 new_version:=(public.p6_project_record_command(tenant,'REVISE_PROJECT_RECORD',gen_random_uuid(),baseline,'{}','QA nouveau changement identifié')->>'id')::uuid;
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions WHERE id=new_version AND source_version_id=baseline AND status='DRAFT' AND validated_at IS NULL AND version=2) THEN RAISE EXCEPTION 'NEW_VERSION_OR_HISTORY_LOST';END IF;
 IF (SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.id),'[]') FROM p6one_delivery.project_governance_versions v WHERE project_id=project AND status='VALIDATED' AND id<>baseline)<>before_records THEN RAISE EXCEPTION 'ACQUIRED_VALIDATED_RECORD_CHANGED';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE target_id=baseline AND actor_user_id=actor AND action_key='VALIDATE_PROJECT_RECORD' AND occurred_at IS NOT NULL AND metadata->'after'->>'kind'='BASELINE') THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
 RAISE NOTICE 'PROJECT_BASELINE_CANONICAL_DOCUMENT_SNAPSHOT_SECURITY_IMMUTABILITY_PASS';
END $$;
ROLLBACK;
