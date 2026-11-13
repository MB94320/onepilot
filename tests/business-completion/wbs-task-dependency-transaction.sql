-- Caller opens a savepoint and rolls every fixture back. No production target.
-- The existing second tenant has no task fixture. Create one only inside this
-- rollback savepoint, under an existing non-NOVA project, never a new authority.
-- Explicit human approval: local SQL context simulation, existing active QA
-- Owner only, no JWT signed/secret read/Auth/RBAC/RLS mutation; outer ROLLBACK.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"de75a6bf-48c1-43a9-860b-fca1225ad299","role":"authenticated","aal":"aal2"}',true);
DO $foreign$ DECLARE p uuid;tenant uuid;first_task uuid:=gen_random_uuid();second_task uuid:=gen_random_uuid();link uuid;BEGIN
 SELECT id,organization_id INTO p,tenant FROM public.project_projects WHERE organization_id='a5700000-0000-4000-8000-000000000002' AND archived_at IS NULL LIMIT 1;
 IF p IS NULL THEN RAISE EXCEPTION 'QA_TENANT_B_PROJECT_MISSING';END IF;
 INSERT INTO public.project_tasks(id,organization_id,project_id,code,name) SELECT id,tenant,p,public.next_project_code(tenant,code_prefix=>'T'),'QA rollback — foreign dependency guard' FROM unnest(ARRAY[first_task,second_task]) id;
 INSERT INTO public.project_dependencies(organization_id,project_id,predecessor_task_id,successor_task_id,dependency_type,lag_days) VALUES(tenant,p,first_task,second_task,'SS',2) RETURNING id INTO link;
 PERFORM set_config('qa.foreign_task',second_task::text,true);PERFORM set_config('qa.foreign_link',link::text,true);PERFORM set_config('qa.foreign_project',p::text,true);
END $foreign$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"c49de496-b953-454e-bb4c-77bef464f2a2","role":"authenticated","aal":"aal2"}',true);
DO $cases$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001'; project uuid:=gen_random_uuid();
 task uuid:=gen_random_uuid(); p1 uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid(); p3 uuid:=gen_random_uuid();
 version timestamptz; expected jsonb; before_task jsonb; before_links jsonb; after_links jsonb;
 preserved jsonb; result jsonb; reference text; journal integer; before_project jsonb; affected integer;
BEGIN
 IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'WRONG_DATABASE';END IF;
 INSERT INTO public.project_projects(id,organization_id,code,name) VALUES(project,tenant,'ALLOCATED','QA rollback — WBS transaction');
 INSERT INTO public.project_tasks(id,organization_id,project_id,code,name) SELECT id,tenant,project,public.next_project_code(tenant,code_prefix=>'T'),'QA rollback atomic task' FROM unnest(ARRAY[task,p1,p2,p3]) id;
 SELECT code INTO reference FROM public.project_tasks WHERE id=task;
 INSERT INTO public.project_dependencies(organization_id,project_id,predecessor_task_id,successor_task_id,dependency_type,lag_days,is_critical) VALUES(tenant,project,p1,task,'SS',3,true);
 SELECT to_jsonb(d) INTO preserved FROM public.project_dependencies d WHERE d.successor_task_id=task;
 -- A: task alone leaves every dependency byte-for-byte unchanged.
 SELECT updated_at INTO version FROM public.project_tasks WHERE id=task;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'patch',jsonb_build_object('description','A task only')),'QA rollback');
 IF (SELECT to_jsonb(d) FROM public.project_dependencies d WHERE d.successor_task_id=task) IS DISTINCT FROM preserved THEN RAISE EXCEPTION 'A_DEPENDENCIES_REWRITTEN';END IF;
 -- B: ADD p2 + KEEP p1 including id/created_at/type/lag/critical.
 SELECT updated_at INTO version FROM public.project_tasks WHERE id=task;
 SELECT jsonb_agg(jsonb_build_object('id',id,'predecessor_task_id',predecessor_task_id,'dependency_type',dependency_type,'lag_days',lag_days,'is_critical',is_critical)) INTO expected FROM public.project_dependencies WHERE successor_task_id=task;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies',expected,'dependencies',jsonb_build_array(p1,p2),'patch',jsonb_build_object('description','B add')),'QA rollback');
 IF result->>'added'<>'1' OR result->>'kept'<>'1' OR (SELECT to_jsonb(d) FROM public.project_dependencies d WHERE d.successor_task_id=task AND d.predecessor_task_id=p1) IS DISTINCT FROM preserved THEN RAISE EXCEPTION 'B_ADD_KEEP_FAILED';END IF;
 -- C: REMOVE only p2, retaining p1 exactly.
 SELECT updated_at INTO version FROM public.project_tasks WHERE id=task;
 SELECT jsonb_agg(jsonb_build_object('id',id,'predecessor_task_id',predecessor_task_id,'dependency_type',dependency_type,'lag_days',lag_days,'is_critical',is_critical)) INTO expected FROM public.project_dependencies WHERE successor_task_id=task;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies',expected,'dependencies',jsonb_build_array(p1),'patch',jsonb_build_object('description','C remove')),'QA rollback');
 IF result->>'removed'<>'1' OR (SELECT count(*) FROM public.project_dependencies WHERE successor_task_id=task)<>1 THEN RAISE EXCEPTION 'C_REMOVE_FAILED';END IF;
 -- D: UPDATE an existing lag without replacing its identity, type or creation.
 SELECT updated_at INTO version FROM public.project_tasks WHERE id=task;
 SELECT jsonb_agg(jsonb_build_object('id',id,'predecessor_task_id',predecessor_task_id,'dependency_type',dependency_type,'lag_days',lag_days,'is_critical',is_critical)) INTO expected FROM public.project_dependencies WHERE successor_task_id=task;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies',expected,'dependencies',jsonb_build_array(jsonb_build_object('predecessor_task_id',p1,'lag_days',-2)),'patch',jsonb_build_object('description','D update')),'QA rollback');
 IF result->>'updated'<>'1' OR (SELECT to_jsonb(d)-'lag_days' FROM public.project_dependencies d WHERE d.successor_task_id=task) IS DISTINCT FROM preserved-'lag_days' OR (SELECT lag_days FROM public.project_dependencies WHERE successor_task_id=task)<>-2 THEN RAISE EXCEPTION 'D_PARAMETER_OR_ID_FAILED';END IF;
 INSERT INTO public.project_dependencies(organization_id,project_id,predecessor_task_id,successor_task_id) VALUES(tenant,project,p2,task);
 SELECT to_jsonb(d) INTO preserved FROM public.project_dependencies d WHERE d.successor_task_id=task AND d.predecessor_task_id=p1;
 -- E: ADD p3, REMOVE p2, KEEP p1 in one action.
 SELECT updated_at INTO version FROM public.project_tasks WHERE id=task;
 SELECT jsonb_agg(jsonb_build_object('id',id,'predecessor_task_id',predecessor_task_id,'dependency_type',dependency_type,'lag_days',lag_days,'is_critical',is_critical)) INTO expected FROM public.project_dependencies WHERE successor_task_id=task;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies',expected,'dependencies',jsonb_build_array(p1,p3),'patch',jsonb_build_object('description','E mixed')),'QA rollback');
 IF result->>'added'<>'1' OR result->>'removed'<>'1' OR result->>'kept'<>'1' OR (SELECT to_jsonb(d) FROM public.project_dependencies d WHERE d.successor_task_id=task AND d.predecessor_task_id=p1) IS DISTINCT FROM preserved THEN RAISE EXCEPTION 'E_DIFF_FAILED';END IF;
 -- F: genuine constraint error AFTER task UPDATE, not a fake success/precheck.
 SELECT updated_at,to_jsonb(t) INTO version,before_task FROM public.project_tasks t WHERE id=task;
 SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]') INTO before_links FROM public.project_dependencies d WHERE d.successor_task_id=task;
 SELECT to_jsonb(p) INTO before_project FROM public.project_projects p WHERE id=project;
 SELECT count(*) INTO journal FROM public.project_audit_events WHERE project_id=project;
 SELECT jsonb_agg(jsonb_build_object('id',id,'predecessor_task_id',predecessor_task_id,'dependency_type',dependency_type,'lag_days',lag_days,'is_critical',is_critical)) INTO expected FROM public.project_dependencies WHERE successor_task_id=task;
 BEGIN
  PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies',expected,'dependencies',jsonb_build_array(jsonb_build_object('predecessor_task_id',p1,'lag_days',null),p3),'patch',jsonb_build_object('description','MUST ROLLBACK','progress_percent',37.375)),'QA rollback');
  RAISE EXCEPTION 'F_ERROR_NOT_RAISED';
 EXCEPTION WHEN not_null_violation THEN NULL;END;
 SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]') INTO after_links FROM public.project_dependencies d WHERE d.successor_task_id=task;
 IF (SELECT to_jsonb(t) FROM public.project_tasks t WHERE id=task) IS DISTINCT FROM before_task OR after_links IS DISTINCT FROM before_links OR (SELECT to_jsonb(p) FROM public.project_projects p WHERE id=project) IS DISTINCT FROM before_project OR (SELECT count(*) FROM public.project_audit_events WHERE project_id=project)<>journal THEN RAISE EXCEPTION 'F_PARTIAL_SAVE_OR_AUDIT';END IF;
 -- G: same immutable reference guard at direct RPC boundary.
 BEGIN
  PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'patch',jsonb_build_object('code','FORBIDDEN')),'QA rollback');
  RAISE EXCEPTION 'G_REFERENCE_MUTABLE';
 EXCEPTION WHEN check_violation THEN IF SQLERRM<>'BUSINESS_REFERENCE_IMMUTABLE' THEN RAISE;END IF;END;
 IF (SELECT code FROM public.project_tasks WHERE id=task)<>reference THEN RAISE EXCEPTION 'G_REFERENCE_CHANGED';END IF;
 -- H: wrong tenant predecessor, self and duplicate are refused without writes.
 IF nullif(current_setting('qa.foreign_task',true),'') IS NULL THEN RAISE EXCEPTION 'CROSS_TENANT_FIXTURE_MISSING';END IF;
 IF EXISTS(SELECT 1 FROM public.project_tasks WHERE id=current_setting('qa.foreign_task')::uuid) OR EXISTS(SELECT 1 FROM public.project_dependencies WHERE id=current_setting('qa.foreign_link')::uuid) THEN RAISE EXCEPTION 'CROSS_TENANT_READ_LEAK';END IF;
 UPDATE public.project_dependencies SET lag_days=999 WHERE id=current_setting('qa.foreign_link')::uuid;
 GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>0 THEN RAISE EXCEPTION 'CROSS_TENANT_UPDATE_LEAK';END IF;
 DELETE FROM public.project_dependencies WHERE id=current_setting('qa.foreign_link')::uuid;
 GET DIAGNOSTICS affected=ROW_COUNT;IF affected<>0 THEN RAISE EXCEPTION 'CROSS_TENANT_DELETE_LEAK';END IF;
 BEGIN
  PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),current_setting('qa.foreign_task')::uuid,jsonb_build_object('projectId',current_setting('qa.foreign_project'),'expectedUpdatedAt',version,'patch',jsonb_build_object('description','CROSS TENANT')),'QA rollback');
  RAISE EXCEPTION 'CROSS_TENANT_RPC_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'WBS_SAVE_DENIED' THEN RAISE;END IF;END;
 FOR result IN SELECT value FROM jsonb_array_elements(jsonb_build_array(jsonb_build_array(current_setting('qa.foreign_task')),jsonb_build_array(task),jsonb_build_array(p1,p1))) LOOP
  BEGIN
   PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies',expected,'dependencies',result,'patch',jsonb_build_object('description','FORBIDDEN')),'QA rollback');
   RAISE EXCEPTION 'H_INVALID_LINK_ACCEPTED';
  EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'PROJECT_DEPENDENCY_SCOPE_MISMATCH' THEN RAISE;END IF;END;
 END LOOP;
 -- Detect a stale task version and a concurrent relation change.
 BEGIN
  PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version-interval '1 second','patch',jsonb_build_object('description','STALE')),'QA rollback');
  RAISE EXCEPTION 'STALE_TASK_ACCEPTED';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'WBS_VERSION_CONFLICT' THEN RAISE;END IF;END;
 BEGIN
  PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),task,jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'expectedDependencies','[]'::jsonb,'dependencies',jsonb_build_array(p1),'patch',jsonb_build_object('description','STALE LINKS')),'QA rollback');
  RAISE EXCEPTION 'STALE_LINKS_ACCEPTED';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'WBS_DEPENDENCY_CONFLICT' THEN RAISE;END IF;END;
 IF (SELECT to_jsonb(t) FROM public.project_tasks t WHERE id=task) IS DISTINCT FROM before_task THEN RAISE EXCEPTION 'REFUSAL_CHANGED_TASK';END IF;
 IF EXISTS(SELECT 1 FROM public.project_audit_events WHERE project_id=project AND actor_user_id IS DISTINCT FROM auth.uid()) THEN RAISE EXCEPTION 'WRONG_AUDIT_ACTOR';END IF;
 RAISE NOTICE 'PASS SQL QA-context simulation: active Owner tenant A; tenant B tasks/links invisible, direct UPDATE/DELETE affect zero rows, RPC target/link refused; no Auth/role/grant/RLS change; caller enforces outer ROLLBACK';
 RAISE NOTICE 'PASS WBS A/B/C/D/E/F/G/H: task-only, add/update/remove/keep, exact metadata/identity, mid-operation rollback incl. task/project/audit, immutable reference, cross-tenant/self/duplicate refusals, optimistic task/link conflicts';
END;
$cases$;
RESET ROLE;
