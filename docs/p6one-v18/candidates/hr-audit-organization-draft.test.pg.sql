-- Requires the isolated QMS migration fixture and two synthetic organizations.
SET ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
DO $test$
DECLARE
  tenant constant uuid := 'bbb00000-0000-0000-0000-000000000001';
  other_tenant constant uuid := 'bbb00000-0000-0000-0000-000000000002';
  audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
  draft jsonb;
BEGIN
  draft := public.p6one_hr_audit_create(tenant, audit, 'Audit RH synthetic', '2026-12-12', 'Planning and training');
  IF draft->>'id' IS DISTINCT FROM audit::text
    OR draft->>'number' !~ '^AUD-'
    OR draft->>'stage' IS DISTINCT FROM 'planned'
    OR jsonb_array_length(draft->'template'->'questions') IS DISTINCT FROM 40
    OR jsonb_array_length(draft->'template'->'themes') IS DISTINCT FROM 8
    OR draft->'assessment'->>'total' IS DISTINCT FROM '40'
    OR draft->'assessment'->>'score' IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid organization draft or assessment';
  END IF;
  IF public.p6one_hr_audit_read(tenant, audit) IS DISTINCT FROM draft
    OR public.p6one_hr_audit_create(tenant, audit, 'Audit RH synthetic', '2026-12-12', 'Planning and training') IS DISTINCT FROM draft THEN
    RAISE EXCEPTION 'Read or exact retry differs';
  END IF;
  IF EXISTS(SELECT 1 FROM public.project_audits WHERE id=audit)
    OR EXISTS(SELECT 1 FROM public.project_audit_events WHERE entity_id=audit)
    OR EXISTS(SELECT 1 FROM public.project_audit_themes WHERE audit_scope='hr')
    OR EXISTS(SELECT 1 FROM public.project_audit_questions WHERE template_id='P6ONE_HR_AUDIT') THEN
    RAISE EXCEPTION 'Direct access leaked the HR audit record, event or catalogue';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_audit_create(tenant, audit, 'Different title', '2026-12-12', null);
    RAISE EXCEPTION 'Conflicting retry succeeded';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    PERFORM public.p6one_hr_audit_read(other_tenant, audit);
    RAISE EXCEPTION 'Cross-tenant audit read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', false);
  BEGIN
    PERFORM public.p6one_hr_audit_read(tenant, audit);
    RAISE EXCEPTION 'AAL1 audit read succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}', false);
  BEGIN
    PERFORM public.p6one_hr_audit_read(tenant, audit);
    RAISE EXCEPTION 'Quality user without HR reporting accessed the audit';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}', false);
  IF public.p6one_hr_audit_read(tenant, audit) IS DISTINCT FROM draft THEN
    RAISE EXCEPTION 'Authorized reader cannot read';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_audit_create(tenant, 'ccc00000-0000-0000-0000-000000000002', 'Other draft', '2026-12-12', null);
    RAISE EXCEPTION 'Read-only actor created draft';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$test$;
RESET ROLE;

DO $test$
DECLARE
  audit constant uuid := 'ccc00000-0000-0000-0000-000000000001';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.project_audits WHERE id=audit AND project_id IS NULL
      AND audit_type='internal' AND template_id='P6ONE_HR_AUDIT'
  ) OR (
    SELECT count(*) FROM public.project_audit_events WHERE entity_id=audit
      AND action='insert' AND actor_user_id='aaa00000-0000-0000-0000-000000000001'
  ) <> 1 THEN
    RAISE EXCEPTION 'Persisted authoritative audit trace is missing';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.project_audits WHERE project_id IS NOT NULL AND audit_type='delivery'
  ) THEN
    RAISE EXCEPTION 'Legacy project audit fixture was lost';
  END IF;
  PERFORM set_config('request.jwt.claims',
    '{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', false);
  BEGIN
    INSERT INTO public.project_audit_responses
      (organization_id,project_id,audit_id,theme_id,question_id,answer)
    SELECT a.organization_id,a.project_id,a.id,q.theme_id,q.id,'yes'
    FROM public.project_audits a
    JOIN public.project_audit_questions q ON q.organization_id=a.organization_id AND q.code='RH-A01'
    WHERE a.audit_type='delivery' AND a.project_id IS NOT NULL;
    RAISE EXCEPTION 'An HR question entered an unversioned project audit';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'AUDIT_QUESTION_SCOPE_DENIED' THEN RAISE; END IF;
  END;
  IF has_function_privilege('anon','public.p6one_hr_audit_read(uuid,uuid)','execute')
    OR has_function_privilege('service_role','public.p6one_hr_audit_create(uuid,uuid,text,date,text)','execute') THEN
    RAISE EXCEPTION 'Unexpected RPC privilege';
  END IF;
END
$test$;
