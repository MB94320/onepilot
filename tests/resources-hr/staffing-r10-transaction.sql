\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';

DO $setup$
DECLARE
  tenant_a uuid;
  tenant_b uuid;
  writer uuid;
  reader uuid;
  outsider uuid;
  example public.project_staffing_assignments;
BEGIN
  IF current_database() <> 'p6one_resources_hr_20261022' THEN
    RAISE EXCEPTION 'RH_SYNTHETIC_TARGET_REQUIRED';
  END IF;
  SELECT id INTO STRICT tenant_a FROM public.organizations WHERE slug='qa-rh-a' AND name='QA RH SYNTHETIC A';
  SELECT id INTO STRICT tenant_b FROM public.organizations WHERE slug='qa-rh-b' AND name='QA RH SYNTHETIC B';
  SELECT u.id INTO STRICT writer FROM auth.users u JOIN public.profiles p ON p.id=u.id
    JOIN public.organization_members m ON m.user_id=u.id AND m.organization_id=tenant_a
    WHERE p.full_name='QA RH writer' AND m.status='active';
  SELECT u.id INTO STRICT reader FROM auth.users u JOIN public.profiles p ON p.id=u.id
    JOIN public.organization_members m ON m.user_id=u.id AND m.organization_id=tenant_a
    WHERE p.full_name='QA RH reader' AND m.status='active';
  SELECT u.id INTO STRICT outsider FROM auth.users u JOIN public.profiles p ON p.id=u.id
    JOIN public.organization_members m ON m.user_id=u.id AND m.organization_id=tenant_b
    WHERE p.full_name='QA RH outsider' AND m.status='active';
  IF writer=reader OR writer=outsider OR reader=outsider THEN RAISE EXCEPTION 'RH_FIXTURE_ACTORS_NOT_DISTINCT'; END IF;

  SELECT a.* INTO STRICT example FROM public.project_staffing_assignments a
    JOIN public.hr_employees e ON e.id=a.employee_id AND e.organization_id=tenant_a
    JOIN public.project_projects p ON p.id=a.project_id AND p.organization_id=tenant_a
    JOIN public.hr_functions f ON f.id=a.function_id AND f.organization_id=tenant_a
    WHERE a.organization_id=tenant_a AND a.assignment_reason LIKE 'QA%'
      AND a.assignment_status IN ('planned','confirmed','active')
      AND concat_ws(' ',e.first_name,e.last_name) LIKE 'QA%' AND e.is_active
      AND p.code LIKE 'QA%' AND f.is_active AND a.end_date>a.start_date
      AND EXISTS (
        SELECT 1 FROM public.hr_employee_contracts c
        WHERE c.employee_id=e.id AND c.organization_id=tenant_a
          AND c.start_date<=a.start_date AND (c.end_date IS NULL OR c.end_date>=a.end_date)
          AND c.status IN ('active','signed','current','confirmed')
      )
    ORDER BY a.start_date,a.id LIMIT 1;

  PERFORM set_config('p6one.r10_staffing',jsonb_build_object(
    'tenant',tenant_a,'writer',writer,'reader',reader,'outsider',outsider,
    'employee',example.employee_id,'project',example.project_id,'function',example.function_id,
    'start',example.start_date,'end',example.end_date
  )::text,true);
END $setup$;
SELECT gen_random_uuid() AS need_id, gen_random_uuid() AS assignment_id \gset
SELECT set_config('p6one.r10_need_id', :'need_id', true) IS NOT NULL AS need_scope_set,
       set_config('p6one.r10_assignment_id', :'assignment_id', true) IS NOT NULL AS assignment_scope_set;

SET LOCAL ROLE authenticated;
DO $writer$
DECLARE
  fixture jsonb := current_setting('p6one.r10_staffing')::jsonb;
  tenant_id uuid := (fixture->>'tenant')::uuid;
  writer_id uuid := (fixture->>'writer')::uuid;
  project_id_value uuid := (fixture->>'project')::uuid;
  employee_id_value uuid := (fixture->>'employee')::uuid;
  role_id uuid := (fixture->>'function')::uuid;
  from_day date := (fixture->>'start')::date;
  to_day date := (fixture->>'end')::date;
  need_id uuid := current_setting('p6one.r10_need_id')::uuid;
  assignment_id uuid := current_setting('p6one.r10_assignment_id')::uuid;
  need_version timestamptz;
  assignment_version timestamptz;
  affected integer;
  body jsonb := jsonb_build_object('project_id',project_id_value,'title','QA R10 staffing transaction',
    'requested_function_id',role_id,'start_date',from_day,'end_date',to_day,'requested_hours',10,
    'staffing_status','open','priority','normal','decision_comment','QA R10 rollback-only staffing workflow');
BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',writer_id,'role','authenticated')::text,true);
  IF current_user<>'authenticated' OR auth.uid() IS DISTINCT FROM writer_id OR
     NOT public.p6one_authorize(tenant_id,'resources','READ') OR NOT public.p6one_authorize(tenant_id,'resources','WRITE') THEN
    RAISE EXCEPTION 'RH_WRITER_AUTHORITY_REQUIRED';
  END IF;
  IF public.p6one_hr_save_staffing_need(tenant_id,need_id,NULL,body,'[]') IS DISTINCT FROM need_id THEN
    RAISE EXCEPTION 'RH_NEED_CREATE_ID_UNCONFIRMED';
  END IF;
  SELECT updated_at INTO STRICT need_version FROM public.project_staffing_needs
    WHERE id=need_id AND organization_id=tenant_id AND project_id=project_id_value AND requested_hours=10;
  IF public.p6one_hr_save_staffing_need(tenant_id,need_id,need_version,'{"requested_hours":12}','[]') IS DISTINCT FROM need_id THEN
    RAISE EXCEPTION 'RH_NEED_EDIT_ID_UNCONFIRMED';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.project_staffing_needs WHERE id=need_id AND organization_id=tenant_id AND requested_hours=12) THEN
    RAISE EXCEPTION 'RH_NEED_EDIT_NOT_VISIBLE';
  END IF;
  RAISE NOTICE 'RH_NEED_CREATE_EDIT_READ_PASS';

  INSERT INTO public.project_staffing_assignments(id,organization_id,employee_id,project_id,staffing_need_id,function_id,start_date,end_date,
    planned_hours,allocation_percent,assignment_status,assignment_reason)
  VALUES(assignment_id,tenant_id,employee_id_value,project_id_value,need_id,role_id,from_day,to_day,4,0.05,'planned','QA R10 linked assignment');
  SELECT updated_at INTO STRICT assignment_version FROM public.project_staffing_assignments
    WHERE id=assignment_id AND organization_id=tenant_id AND staffing_need_id=need_id AND planned_hours=4;
  UPDATE public.project_staffing_assignments SET planned_hours=5,assignment_reason='QA R10 edited assignment'
    WHERE id=assignment_id AND organization_id=tenant_id AND updated_at=assignment_version;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>1 OR NOT EXISTS (
    SELECT 1 FROM public.project_staffing_assignments a JOIN public.project_staffing_needs n ON n.id=a.staffing_need_id
    WHERE a.id=assignment_id AND a.organization_id=tenant_id AND a.project_id=project_id_value
      AND a.employee_id=employee_id_value AND a.start_date=from_day AND a.end_date=to_day AND a.planned_hours=5 AND n.id=need_id
  ) THEN RAISE EXCEPTION 'RH_ASSIGNMENT_EDIT_NOT_VISIBLE'; END IF;
  RAISE NOTICE 'RH_ASSIGNMENT_CREATE_EDIT_LINK_READ_PASS';

  BEGIN
    UPDATE public.project_staffing_assignments SET end_date=to_day+1
      WHERE id=assignment_id AND organization_id=tenant_id;
    RAISE EXCEPTION 'RH_ASSIGNMENT_OUTSIDE_NEED_ACCEPTED';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT IN ('RH_ASSIGNMENT_NEED_PERIOD_DENIED','RH_ASSIGNMENT_OUTSIDE_CONTRACT') THEN RAISE; END IF;
  END;
  RAISE NOTICE 'RH_ASSIGNMENT_OUTSIDE_PERIOD_DENIED';

  IF (SELECT count(*) FROM public.project_staffing_audit_events
      WHERE organization_id=tenant_id AND actor_user_id=writer_id AND entity_table='project_staffing_needs' AND entity_id=need_id)<2
    OR (SELECT count(*) FROM public.project_staffing_audit_events
      WHERE organization_id=tenant_id AND actor_user_id=writer_id AND entity_table='project_staffing_assignments' AND entity_id=assignment_id)<2 THEN
    RAISE EXCEPTION 'RH_STAFFING_AUDIT_NOT_VISIBLE';
  END IF;
  RAISE NOTICE 'RH_NEED_AND_ASSIGNMENT_AUDIT_PASS';
END $writer$;

DO $boundaries$
DECLARE
  fixture jsonb := current_setting('p6one.r10_staffing')::jsonb;
  tenant_id uuid := (fixture->>'tenant')::uuid;
  need_id uuid := current_setting('p6one.r10_need_id')::uuid;
  assignment_id uuid := current_setting('p6one.r10_assignment_id')::uuid;
  affected integer;
BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',fixture->>'reader','role','authenticated')::text,true);
  IF NOT EXISTS(SELECT 1 FROM public.project_staffing_assignments WHERE id=assignment_id AND organization_id=tenant_id) THEN
    RAISE EXCEPTION 'RH_READER_CANNOT_READ';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_save_staffing_need(tenant_id,need_id,NULL,'{}','[]');
    RAISE EXCEPTION 'RH_READER_NEED_WRITE_ACCEPTED';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'RH_NEED_WRITE_DENIED' THEN RAISE; END IF;
  END;
  UPDATE public.project_staffing_assignments SET planned_hours=9 WHERE id=assignment_id AND organization_id=tenant_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'RH_READER_ASSIGNMENT_WRITE_ACCEPTED'; END IF;
  RAISE NOTICE 'RH_READER_READ_WRITE_BOUNDARY_PASS';

  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',fixture->>'outsider','role','authenticated')::text,true);
  IF EXISTS(SELECT 1 FROM public.project_staffing_needs WHERE id=need_id)
    OR EXISTS(SELECT 1 FROM public.project_staffing_assignments WHERE id=assignment_id)
    OR EXISTS(SELECT 1 FROM public.project_staffing_audit_events WHERE entity_id IN (need_id,assignment_id)) THEN
    RAISE EXCEPTION 'RH_FOREIGN_TENANT_DATA_VISIBLE';
  END IF;
  BEGIN
    PERFORM public.p6one_hr_save_staffing_need(tenant_id,need_id,NULL,'{}','[]');
    RAISE EXCEPTION 'RH_FOREIGN_TENANT_NEED_WRITE_ACCEPTED';
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM <> 'RH_NEED_WRITE_DENIED' THEN RAISE; END IF;
  END;
  UPDATE public.project_staffing_assignments SET planned_hours=9 WHERE id=assignment_id AND organization_id=tenant_id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'RH_FOREIGN_TENANT_ASSIGNMENT_WRITE_ACCEPTED'; END IF;
  RAISE NOTICE 'RH_FOREIGN_TENANT_READ_WRITE_AUDIT_BOUNDARY_PASS';
END $boundaries$;
ROLLBACK;

SELECT NOT EXISTS(SELECT 1 FROM public.project_staffing_needs WHERE id=:'need_id')
   AND NOT EXISTS(SELECT 1 FROM public.project_staffing_assignments WHERE id=:'assignment_id')
   AND NOT EXISTS(SELECT 1 FROM public.project_staffing_audit_events WHERE entity_id IN (:'need_id',:'assignment_id')) AS rollback_ok \gset
\if :rollback_ok
  \echo RH_STAFFING_R10_ROLLBACK_PASS
\else
  SELECT 1/0 AS RH_STAFFING_R10_ROLLBACK_NOT_CONFIRMED;
\endif
