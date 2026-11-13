-- Read-only assertion on the existing synthetic business clone.
BEGIN READ ONLY;
DO $test$
BEGIN
 IF current_database() <> 'p6one_business_completion_20261012a' THEN
  RAISE EXCEPTION 'QUALITY_R10_LOCAL_CLONE_REQUIRED';
 END IF;
 IF (SELECT count(*) FROM pg_class WHERE relrowsecurity AND oid IN (
   'public.project_audits'::regclass, 'public.project_audit_questions'::regclass,
   'public.project_audit_themes'::regclass, 'public.project_audit_responses'::regclass,
   'public.project_actions'::regclass, 'public.project_nonconformities'::regclass
 )) <> 6 THEN RAISE EXCEPTION 'QUALITY_R10_RLS_REQUIRED'; END IF;
 IF EXISTS (SELECT FROM pg_proc WHERE prosecdef AND oid IN (
   'public.p6_project_record_detail(uuid,uuid)'::regprocedure,
   'public.p6_project_requirement_detail(uuid,uuid)'::regprocedure
 )) THEN RAISE EXCEPTION 'QUALITY_R10_PUBLIC_WRAPPER_MUST_INVOKE'; END IF;
 IF has_function_privilege('anon','public.p6_project_record_detail(uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.p6_project_requirement_detail(uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'QUALITY_R10_ANON_EXECUTE'; END IF;
END $test$;

SELECT jsonb_build_object(
  'tenant', a.id, 'otherTenant', b.id, 'otherProject', (
    SELECT id FROM public.project_projects WHERE organization_id=b.id AND archived_at IS NULL ORDER BY id LIMIT 1
  ), 'project', p.id, 'owner', m.user_id, 'external', e.user_id
) AS fixture
FROM public.organizations a
JOIN public.organizations b ON b.slug='nexa-conseil'
JOIN public.project_projects p ON p.organization_id=a.id AND p.code='AST-IND-2604'
JOIN public.organization_members m ON m.organization_id=a.id AND m.role='owner' AND m.status='active'
JOIN public.organization_members e ON e.organization_id=a.id AND e.role='external' AND e.status='active'
WHERE a.slug='asteria-industries'
\gset
SELECT set_config('p6one.r10.fixture', :'fixture', true) IS NOT NULL AS fixture_bound;
SET LOCAL ROLE authenticated;
DO $test$
DECLARE f jsonb := current_setting('p6one.r10.fixture')::jsonb;
 tenant uuid := (f->>'tenant')::uuid; project uuid := (f->>'project')::uuid;
 result jsonb;
BEGIN
 PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',f->>'owner','aal','aal2')::text,true);
 result := public.p6_project_record_detail(tenant,project);
 IF jsonb_typeof(result->'people') IS DISTINCT FROM 'array' OR jsonb_typeof(result->'actions') IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'QUALITY_R10_INVALID_PROJECT_PROJECTION'; END IF;
 result := public.p6_project_requirement_detail(tenant,project);
 IF jsonb_typeof(result->'gates') IS DISTINCT FROM 'array' OR jsonb_typeof(result->'requirements') IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'QUALITY_R10_INVALID_REQUIREMENT_PROJECTION'; END IF;
 IF NOT EXISTS (SELECT FROM public.project_audits WHERE organization_id=tenant AND project_id=project AND archived_at IS NULL)
 THEN RAISE EXCEPTION 'QUALITY_R10_MISSING_AUTHORIZED_AUDIT'; END IF;
 IF EXISTS (SELECT FROM public.project_audits WHERE organization_id=(f->>'otherTenant')::uuid)
 OR EXISTS (SELECT FROM public.project_actions WHERE organization_id=(f->>'otherTenant')::uuid)
 THEN RAISE EXCEPTION 'QUALITY_R10_CROSS_TENANT_ROWS'; END IF;
 BEGIN
  PERFORM public.p6_project_record_detail((f->>'otherTenant')::uuid,(f->>'otherProject')::uuid);
  RAISE EXCEPTION 'QUALITY_R10_CROSS_TENANT_PROJECT_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_project_requirement_detail(tenant,(f->>'otherProject')::uuid);
  RAISE EXCEPTION 'QUALITY_R10_CROSS_TENANT_REQUIREMENTS_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',f->>'external','aal','aal2')::text,true);
 IF public.p6one_authorize(tenant,'quality','WRITE') IS TRUE THEN RAISE EXCEPTION 'QUALITY_R10_EXTERNAL_WRITE'; END IF;
END $test$;
SELECT 'QUALITY_R10_PROJECTION_RLS_OK';
ROLLBACK;
