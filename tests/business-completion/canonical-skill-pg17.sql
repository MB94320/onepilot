BEGIN;
DO $$ BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' OR current_setting('server_version')<>'17.6' THEN RAISE EXCEPTION 'LOCAL_ONLY'; END IF;
END $$;
CREATE FUNCTION pg_temp.expect_deny(q text,code text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN IF position(code IN SQLERRM)>0 THEN RETURN; ELSE RAISE; END IF; END;
RAISE EXCEPTION 'EXPECTED_DENIAL_MISSING: %',code; END $$;
GRANT EXECUTE ON FUNCTION pg_temp.expect_deny(text,text) TO authenticated;
DO $$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001';other_tenant uuid:='a5700000-0000-4000-8000-000000000002';
 employee uuid:='fac30000-0000-4000-8000-000000000102';skill uuid:='7464f718-ace7-4090-93f0-8a5abd97699f';
 owner_user uuid:='c49de496-b953-454e-bb4c-77bef464f2a2';external_user uuid;assessment uuid:=gen_random_uuid();
 before_legacy bigint;
BEGIN
 SELECT count(*) INTO before_legacy FROM public.hr_employee_skills WHERE skill_id IS NOT NULL;
 SELECT user_id INTO external_user FROM public.organization_members WHERE organization_id=tenant AND role='external' AND status='active' LIMIT 1;
 IF external_user IS NULL THEN RAISE EXCEPTION 'ACQUIRED_FIXTURES_REQUIRED';END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.hr_employee_skills'::regclass) THEN RAISE EXCEPTION 'RLS_DISABLED';END IF;
 IF has_function_privilege('authenticated','public.check_employee_skill_reference_scope()','EXECUTE')
 OR has_function_privilege('anon','public.check_employee_skill_reference_scope()','EXECUTE')
 OR (SELECT prosecdef FROM pg_proc WHERE oid='public.check_employee_skill_reference_scope()'::regprocedure) THEN RAISE EXCEPTION 'TRIGGER_PERMISSION_EXPANSION';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated','aal','aal1')::text,true);
 SET LOCAL ROLE authenticated;
 INSERT INTO public.hr_employee_skills(id,organization_id,employee_id,canonical_skill_id,level,current_level,evidence,validation_status)
 VALUES(assessment,tenant,employee,skill,3,3,'Assertion synthétique transactionnelle, pas évaluation RH réelle','declared');
 IF NOT EXISTS(SELECT 1 FROM public.hr_employee_skills WHERE id=assessment AND skill_id IS NULL AND canonical_skill_id=skill AND validation_status='declared' AND validated_at IS NULL) THEN RAISE EXCEPTION 'CANONICAL_WRITE_FAILED';END IF;
 PERFORM pg_temp.expect_deny(format('INSERT INTO public.hr_employee_skills(organization_id,employee_id,canonical_skill_id,level) VALUES(%L,%L,%L,3)',other_tenant,employee,skill),'RESOURCE_TENANT_MISMATCH');
 PERFORM pg_temp.expect_deny(format('UPDATE public.hr_employee_skills SET skill_id=%L WHERE id=%L',skill,assessment),'LEGACY_SKILL_TENANT_MISMATCH');
 PERFORM pg_temp.expect_deny(format('UPDATE public.hr_employee_skills SET canonical_skill_id=NULL WHERE id=%L',assessment),'hr_employee_skills_reference_source_check');
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM public.project_staffing_audit_events WHERE entity_id=assessment AND actor_user_id=owner_user AND action='insert') THEN RAISE EXCEPTION 'AUDIT_MISSING';END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',external_user,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 IF EXISTS(SELECT 1 FROM public.hr_employee_skills WHERE id=assessment) THEN RAISE EXCEPTION 'EXTERNAL_READ_LEAK';END IF;
 PERFORM pg_temp.expect_deny(format('INSERT INTO public.hr_employee_skills(organization_id,employee_id,canonical_skill_id,level) VALUES(%L,%L,%L,3)',tenant,employee,skill),'row-level security');
 RESET ROLE;
 IF (SELECT count(*) FROM public.hr_employee_skills WHERE skill_id IS NOT NULL)<>before_legacy THEN RAISE EXCEPTION 'LEGACY_MUTATED';END IF;
END $$;
ROLLBACK;
