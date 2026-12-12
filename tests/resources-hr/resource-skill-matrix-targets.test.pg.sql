-- Run after the canonical skill v2 bench, before its rollback, and
-- install sirh-skill-matrix-targets.sql before executing this test.
RESET ROLE;
INSERT INTO public.hr_employee_skills(id,organization_id,employee_id,skill_id,initial_level,current_level,level,validation_status,status,target_level)
VALUES ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',
 '30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001',1,1,1,'declared','active',2);
UPDATE public.bench_role SET permissions=ARRAY['READ'] WHERE user_id='20000000-0000-4000-8000-000000000003';

SET ROLE authenticated;
SET bench.uid='20000000-0000-4000-8000-000000000002';
SET bench.session='60000000-0000-4000-8000-000000000002';
SET bench.aal='aal2';
DO $test$
DECLARE
 v_org uuid:='10000000-0000-4000-8000-000000000001';
 v_employee uuid:='30000000-0000-4000-8000-000000000001';
 v_manager uuid:='30000000-0000-4000-8000-000000000002';
 v_outside uuid:='30000000-0000-4000-8000-000000000004';
 v_a uuid:='50000000-0000-4000-8000-000000000001';
 v_b uuid:='50000000-0000-4000-8000-000000000002';
 v_batch jsonb;
 v_before bigint;
BEGIN
 PERFORM public.bench_check(public.p6one_hr_skill_matrix_write_access(v_org,ARRAY[v_employee,v_manager,v_outside])
   =ARRAY[v_employee,v_manager],'manager exact eligible roster');
 SELECT count(*) INTO v_before FROM public.hr_audit_logs WHERE entity_id IN (v_a,v_b);
 SELECT jsonb_agg(jsonb_build_object('employee_id',employee_id,'assessment_id',id,'expected_updated_at',updated_at,
  'target_level',CASE id WHEN v_a THEN 0 END) ORDER BY id)
 INTO v_batch FROM public.hr_employee_skills WHERE id IN (v_a,v_b);

 -- First resource is valid. Second is stale. No row or audit must change.
 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,
  jsonb_set(v_batch,'{1,expected_updated_at}','"2000-01-01T00:00:00Z"')),'RH_SKILL_CONCURRENT_UPDATE');
 PERFORM public.bench_check((SELECT count(*)=v_before FROM public.hr_audit_logs WHERE entity_id IN (v_a,v_b)),'atomic audit rollback');
 PERFORM public.bench_check((SELECT target_level IS NULL FROM public.hr_employee_skills WHERE id=v_a),'atomic target rollback');

 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,
  jsonb_set(v_batch,'{1,employee_id}',to_jsonb(v_outside))),'RH_SKILL_WRITE_DENIED');
 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,
  jsonb_set(v_batch,'{1,validation_status}','"hr_validated"')),'RH_SKILL_MATRIX_EDITS_INVALID');
 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,
  jsonb_set(v_batch,'{1,expected_updated_at}','null')),'RH_SKILL_MATRIX_EDITS_INVALID');
 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,
  jsonb_set(v_batch,'{1,assessment_id}',to_jsonb(v_a))),'RH_SKILL_MATRIX_EDITS_INVALID');
 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,
  jsonb_set(v_batch,'{1,assessment_id}','"50000000-0000-4000-8000-000000000099"')),'RH_SKILL_CONCURRENT_UPDATE');

 PERFORM public.bench_check(public.p6one_hr_skill_matrix_save_targets(v_org,v_batch)=ARRAY[v_a,v_b],'exact collective receipt');
 PERFORM public.bench_check((SELECT target_level=0 AND current_level=4 AND validation_status='hr_validated'
  AND self_assessed_level=2 FROM public.hr_employee_skills WHERE id=v_a),'zero target preserves prior approval and declaration');
 PERFORM public.bench_check((SELECT target_level IS NULL AND current_level=1 FROM public.hr_employee_skills WHERE id=v_b),'clear target preserves current level');
 PERFORM public.bench_check((SELECT count(*)=v_before+2 FROM public.hr_audit_logs WHERE entity_id IN (v_a,v_b)),'one canonical audit per changed resource');
 PERFORM public.bench_failure(format('SELECT public.p6one_hr_skill_matrix_save_targets(%L,%L)',v_org,v_batch),'RH_SKILL_CONCURRENT_UPDATE');
END
$test$;

SET bench.uid='20000000-0000-4000-8000-000000000003';
SET bench.session='60000000-0000-4000-8000-000000000003';
SELECT public.bench_check(cardinality(public.p6one_hr_skill_matrix_write_access('10000000-0000-4000-8000-000000000001',
 ARRAY['30000000-0000-4000-8000-000000000001'::uuid,'30000000-0000-4000-8000-000000000002'::uuid]))=0
 AND (SELECT count(*) FROM public.hr_employee_skills)=3,'read-only owner retains matrix and cannot edit');
SELECT public.bench_failure($sql$SELECT public.p6one_hr_skill_matrix_save_targets('10000000-0000-4000-8000-000000000001',
 '[{"employee_id":"30000000-0000-4000-8000-000000000001","assessment_id":"50000000-0000-4000-8000-000000000001","expected_updated_at":"2026-12-12T00:00:00Z","target_level":3}]')$sql$,'RH_SKILL_WRITE_DENIED');

SET bench.uid='20000000-0000-4000-8000-000000000002';
SET bench.session='60000000-0000-4000-8000-000000000002';
SET bench.aal='aal1';
SELECT public.bench_check(cardinality(public.p6one_hr_skill_matrix_write_access('10000000-0000-4000-8000-000000000001',
 ARRAY['30000000-0000-4000-8000-000000000001'::uuid]))=0,'AAL1 never edits');
RESET ROLE;
SET ROLE anon;
SELECT public.bench_failure($sql$SELECT public.p6one_hr_skill_matrix_write_access('10000000-0000-4000-8000-000000000001',
 ARRAY['30000000-0000-4000-8000-000000000001'::uuid])$sql$,'permission denied for function p6one_hr_skill_matrix_write_access');
RESET ROLE;

-- Use psql variable matrix_targets_rollback for the path to the exact candidate rollback.
\if :{?matrix_targets_rollback}
\i :matrix_targets_rollback
SELECT public.bench_check(to_regprocedure('public.p6one_hr_skill_matrix_save_targets(uuid,jsonb)') IS NULL
 AND to_regprocedure('public.p6one_hr_skill_matrix_write_access(uuid,uuid[])') IS NULL
 AND to_regprocedure('public.p6one_hr_save_skills(uuid,uuid,jsonb)') IS NOT NULL,'rollback removes only matrix commands');
SELECT public.bench_check((SELECT count(*)=2 FROM public.hr_employee_skills
 WHERE id IN ('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002')
 AND (target_level=0 OR target_level IS NULL)),'rollback preserves targets');
SELECT public.bench_check((SELECT count(*)=5 FROM public.hr_audit_logs
 WHERE entity_id IN ('50000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002')),'rollback preserves audits');
\endif
