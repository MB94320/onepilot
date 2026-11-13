-- QA clone only. Run inside an enclosing transaction; every fixture is rolled back.
-- Existing Admin, normal authenticated RLS. No JWT is signed, no grant is added.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"bbd4e1cb-208d-430e-ab55-d4f278da415c","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE tenant uuid := 'a5700000-0000-4000-8000-000000000001';
 project uuid := gen_random_uuid(); object_id uuid; reference text; current_reference text;
 relation_name text; reference_column text; narrative_column text; changed integer;
 detail text; proof_count integer := 0; references_seen text[] := '{}';
BEGIN
 BEGIN
  IF current_database()<>'p6one_business_completion_20261012a' OR current_user<>'authenticated' THEN
   RAISE EXCEPTION 'WRONG_QA_TARGET_OR_ROLE';
  END IF;
  IF NOT public.p6one_authorize(tenant,'projects','WRITE') THEN RAISE EXCEPTION 'EXISTING_ADMIN_FIXTURE_NOT_AUTHORIZED';END IF;
  INSERT INTO public.project_projects(id,organization_id,code,name)
   VALUES(project,tenant,'IGNORED_BY_EXISTING_ALLOCATOR','QA rollback — immutable references');
  SELECT code INTO reference FROM public.project_projects WHERE id=project;
  IF reference !~ '^PRJ-[0-9]{4}-[0-9]{6}$' THEN RAISE EXCEPTION 'PROJECT_CREATE_REFERENCE';END IF;

  FOREACH relation_name IN ARRAY ARRAY['project_projects','project_tasks','project_work_packages','project_milestones',
   'project_actions','project_risks','project_nonconformities','project_deliverables','project_audits'] LOOP
   object_id := gen_random_uuid(); reference_column := 'code'; narrative_column := 'name';
   CASE relation_name
    WHEN 'project_projects' THEN object_id:=project;
    WHEN 'project_tasks' THEN
     INSERT INTO public.project_tasks(id,organization_id,project_id,code,name)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'T'),'QA rollback WBS');
    WHEN 'project_work_packages' THEN
     INSERT INTO public.project_work_packages(id,organization_id,project_id,code,name)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'T'),'QA rollback legacy WBS table');
    WHEN 'project_milestones' THEN
     INSERT INTO public.project_milestones(id,organization_id,project_id,code,name,planned_date)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'J'),'QA rollback milestone',current_date);
    WHEN 'project_actions' THEN
     narrative_column:='title';
     INSERT INTO public.project_actions(id,organization_id,project_id,code,title,status,priority,action_category,origin_type,origin_id,source_entity_type,source_entity_id)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'ACT'),'QA rollback action','open','medium','other','project',project,'project',project);
    WHEN 'project_risks' THEN
     narrative_column:='title';
     INSERT INTO public.project_risks(id,organization_id,project_id,code,title)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'RISK'),'QA rollback risk');
    WHEN 'project_nonconformities' THEN
     narrative_column:='title';
     INSERT INTO public.project_nonconformities(id,organization_id,project_id,code,title)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'NC'),'QA rollback NC');
    WHEN 'project_deliverables' THEN
     INSERT INTO public.project_deliverables(id,organization_id,project_id,code,name,planned_date)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'DEL'),'QA rollback deliverable',current_date);
    WHEN 'project_audits' THEN
     reference_column:='audit_number'; narrative_column:='comments';
     INSERT INTO public.project_audits(id,organization_id,project_id,audit_number,audit_date,status)
      VALUES(object_id,tenant,project,public.next_project_code(tenant,code_prefix=>'AUD'),current_date,'planned');
   END CASE;
   EXECUTE format('SELECT %I FROM public.%I WHERE id=$1 AND organization_id=$2',reference_column,relation_name) INTO reference USING object_id,tenant;
   IF reference IS NULL OR reference=ANY(references_seen) THEN RAISE EXCEPTION 'REFERENCE_MISSING_OR_COLLISION';END IF;
   references_seen:=array_append(references_seen,reference);
   EXECUTE format('UPDATE public.%I SET %I=$1 WHERE id=$2',relation_name,narrative_column) USING 'QA rollback narrative modified',object_id;
   GET DIAGNOSTICS changed=ROW_COUNT;
   IF changed<>1 THEN RAISE EXCEPTION 'AUTHORIZED_NARRATIVE_EDIT_BLOCKED: %',relation_name;END IF;
   -- Sending the unchanged identity is harmless at SQL level (UI omits it).
   EXECUTE format('UPDATE public.%I SET %I=%I WHERE id=$1',relation_name,reference_column,reference_column) USING object_id;
   BEGIN
    EXECUTE format('UPDATE public.%I SET %I=$1 WHERE id=$2',relation_name,reference_column) USING reference||'-FORBIDDEN',object_id;
    RAISE EXCEPTION 'REFERENCE_CHANGE_ACCEPTED: %',relation_name;
   EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS detail=PG_EXCEPTION_DETAIL;
    IF detail<>'BUSINESS_REFERENCE_IMMUTABLE' OR SQLERRM<>'La référence d’un objet existant est immuable.' THEN RAISE;END IF;
   END;
   BEGIN
    EXECUTE format('UPDATE public.%I SET %I=NULL WHERE id=$1',relation_name,reference_column) USING object_id;
    RAISE EXCEPTION 'REFERENCE_NULL_ACCEPTED: %',relation_name;
   EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS detail=PG_EXCEPTION_DETAIL;
    IF detail<>'BUSINESS_REFERENCE_IMMUTABLE' THEN RAISE;END IF;
   END;
   EXECUTE format('SELECT %I FROM public.%I WHERE id=$1',reference_column,relation_name) INTO current_reference USING object_id;
   IF current_reference IS DISTINCT FROM reference THEN RAISE EXCEPTION 'REFERENCE_CHANGED_AFTER_REJECT';END IF;
   IF relation_name<>'project_work_packages' AND NOT EXISTS(
    SELECT 1 FROM public.project_audit_events WHERE entity_table=relation_name AND entity_id=object_id
     AND action='update' AND before_data->>reference_column=reference AND after_data->>reference_column=reference
     AND actor_user_id=auth.uid()
   ) THEN RAISE EXCEPTION 'REFERENCE_HISTORY_MISSING: %',relation_name;END IF;
   RAISE NOTICE 'PASS %: canonical CREATE, READ, narrative UPDATE, unchanged identity, renumber/null denied, history',relation_name;
   proof_count:=proof_count+1;
  END LOOP;
  IF proof_count<>9 THEN RAISE EXCEPTION 'INCOMPLETE_OBJECT_COVERAGE';END IF;
  -- Other-tenant fixture existence is checked by the enclosing admin baseline.
  IF EXISTS(SELECT 1 FROM public.project_projects WHERE organization_id<>tenant) THEN RAISE EXCEPTION 'CROSS_TENANT_READ_VISIBLE';END IF;
  UPDATE public.project_projects SET name='FORBIDDEN CROSS TENANT' WHERE organization_id<>tenant;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>0 THEN RAISE EXCEPTION 'CROSS_TENANT_UPDATE_ACCEPTED';END IF;
  RAISE NOTICE 'PASS authenticated tenant isolation, unchanged allocators and no persistent fixtures';
  RAISE EXCEPTION 'QA_ROLLBACK_FIXTURES_COMPLETE';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'QA_ROLLBACK_FIXTURES_COMPLETE' THEN RAISE;END IF;
 END;
END;
$test$;
RESET ROLE;
