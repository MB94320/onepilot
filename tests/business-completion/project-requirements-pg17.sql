-- Isolated QA only. Every test mutation is rolled back.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal1"}',true);
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';project uuid:='7414c12d-a00e-4450-821f-7f09455b868e';r jsonb;body jsonb;result jsonb;request uuid:=gen_random_uuid();again jsonb;new_id uuid;
BEGIN
 SELECT value INTO r FROM jsonb_array_elements(public.p6_project_requirement_detail(tenant,project)->'requirements') WHERE value->>'id'='a2e4cb48-effd-49ac-bb39-6294f4c1edab';
 body:=jsonb_build_object('id',r->'id','evaluationRevision',r->'evaluation_revision','category','technical','criticality','critical','companyResponse','Transaction QA de test, jamais évaluation persistée','treatmentStatus','analyzed','conformity','partial','evidenceReference','QA rollback test','comment','No business claim','taskId','68c66318-3113-414b-9b68-fa4c410be2e6','deliverableId','312b2863-fd21-4a59-a219-62a0da0a7de2','gateReviewId','590bf71a-5a86-4156-a12a-d693fe4b785d');
 result:=public.p6_project_requirement_command(tenant,project,request,body,'QA targeted test rolled back');
 again:=public.p6_project_requirement_command(tenant,project,request,body,'QA targeted test rolled back');
 IF result<>again THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED';END IF;
 SELECT value INTO again FROM jsonb_array_elements(public.p6_project_requirement_detail(tenant,project)->'requirements') WHERE value->>'id'=r->>'id';
 IF again->'title'<>r->'title' OR again->'revision'<>r->'revision' OR again->'source_reference'<>r->'source_reference' OR (again->>'evaluation_revision')::integer<>(r->>'evaluation_revision')::integer+1 THEN RAISE EXCEPTION 'SOURCE_OVERWRITTEN';END IF;
 BEGIN PERFORM public.p6_project_requirement_command(tenant,project,gen_random_uuid(),body,'QA stale');RAISE EXCEPTION 'STALE_ALLOWED';EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'STALE_REQUIREMENT_EVALUATION' THEN RAISE;END IF;END;
 body:=body||jsonb_build_object('evaluationRevision',again->'evaluation_revision');
 BEGIN PERFORM public.p6_project_requirement_command(tenant,project,gen_random_uuid(),body||jsonb_build_object('title','overwrite'),'QA source test');RAISE EXCEPTION 'SOURCE_ALLOWED';EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'REQUIREMENT_SOURCE_FROZEN' THEN RAISE;END IF;END;
 BEGIN PERFORM public.p6_project_requirement_command(tenant,project,gen_random_uuid(),body||jsonb_build_object('conformity','compliant','evidenceReference',''),'QA missing proof');RAISE EXCEPTION 'EMPTY_PROOF_ALLOWED';EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'REQUIREMENT_PROOF_REQUIRED' THEN RAISE;END IF;END;
 BEGIN PERFORM public.p6_project_requirement_command(tenant,project,gen_random_uuid(),body||jsonb_build_object('taskId','9180e246-9e5e-4590-8f01-e8c3685f10c9'),'QA mismatched WBS');RAISE EXCEPTION 'MISMATCHED_WBS_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.p6_project_requirement_detail('a5700000-0000-4000-8000-000000000002',project);RAISE EXCEPTION 'CROSS_TENANT_READ_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.p6_project_requirement_command('a5700000-0000-4000-8000-000000000002',project,gen_random_uuid(),body,'QA cross tenant');RAISE EXCEPTION 'CROSS_TENANT_WRITE_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 result:=public.p6_project_requirement_command(tenant,project,gen_random_uuid(),jsonb_build_object('title','Rollback-only project requirement','sourceReference','QA test local','acceptanceCriteria','Never retained','category','quality','criticality','normal','treatmentStatus','unprocessed','conformity','unassessed'),'QA create rollback');new_id:=(result->>'id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.p6_project_requirement_detail(tenant,project)->'requirements')x WHERE x->>'id'=new_id::text AND x->>'opportunity_id' IS NULL) THEN RAISE EXCEPTION 'PROJECT_ONLY_CREATE_FAILED';END IF;
END $test$;
SELECT set_config('request.jwt.claims','{"sub":"15100175-5ce3-4e72-bd54-d4f9edf5f21f","role":"authenticated","aal":"aal1"}',true);
DO $test$ BEGIN
 BEGIN PERFORM public.p6_project_requirement_detail('a5700000-0000-4000-8000-000000000001','7414c12d-a00e-4450-821f-7f09455b868e');RAISE EXCEPTION 'PERMISSION_READ_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.p6_project_requirement_command('a5700000-0000-4000-8000-000000000001','7414c12d-a00e-4450-821f-7f09455b868e',gen_random_uuid(),'{}','QA permission');RAISE EXCEPTION 'PERMISSION_WRITE_ALLOWED';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $test$;
RESET ROLE;
DO $test$ BEGIN
 IF has_function_privilege('anon','public.p6_project_requirement_detail(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.p6_project_requirement_command(uuid,uuid,uuid,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'ANON_ALLOWED';END IF;
 IF has_table_privilege('authenticated','p6one_delivery.business_requirements','SELECT,INSERT,UPDATE,DELETE') OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='p6one_delivery.business_requirements'::regclass) THEN RAISE EXCEPTION 'PRIVATE_MASTER_EXPOSED';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.canonical_audit_events WHERE action_key='SAVE_PROJECT_REQUIREMENT' AND actor_user_id='5aa2ba65-467d-42c3-a1bf-bf36331d6afb' AND metadata->'before' IS NOT NULL AND metadata->'after' IS NOT NULL) THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
END $test$;
ROLLBACK;
