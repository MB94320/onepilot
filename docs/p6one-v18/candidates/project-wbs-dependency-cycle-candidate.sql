-- Unapplied candidate. Review the live function body, ownership, EXECUTE ACL and
-- table RLS before a separately authorized rollout. This is based on migration
-- 20261019163540_p6one_wbs_task_dependency_transaction.sql.
-- Applies only to cooperative wbs_task_save calls using the existing project
-- row lock at READ COMMITTED. Check that approved dependency writers use that
-- same lock and each writer can read the whole project graph under current RLS.
-- Direct writes or REPEATABLE READ transactions require separate qualification.
-- The recursive read deduplicates nodes and terminates on historical loops.
-- Existing links can still be removed or have their parameters edited.
-- Exact rollback source: project-wbs-dependency-cycle-rollback.sql.
BEGIN;
-- Extend the existing authorized INVOKER entrypoint. No new EXECUTE grant,
-- SECURITY DEFINER, table, policy, allocator, reference or historical row.
CREATE OR REPLACE FUNCTION public.p6_project_record_command(p_tenant uuid,p_operation text,p_request uuid,p_target uuid,p_payload jsonb,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $function$
DECLARE
 v_project uuid; task_row public.project_tasks; patched public.project_tasks;
 patch jsonb; desired jsonb; expected jsonb; actual jsonb; item jsonb;
 predecessor uuid; predecessors uuid[]:='{}'; link public.project_dependencies;
 new_predecessors uuid[];
 fields text; affected integer; added integer:=0; changed integer:=0; removed integer:=0; kept integer:=0;
 allowed text[]:=ARRAY['name','description','status','start_date','due_date','assignee_employee_id','planned_hours','actual_hours','remaining_hours','progress_percent','priority','task_type','task_kind','wbs_code','deliverable_reference','is_critical','acceptance_criteria'];
BEGIN
 IF p_operation IS DISTINCT FROM 'wbs_task_save' THEN
  RETURN p6one_delivery.governance_command(p_tenant,p_operation,p_request,p_target,p_payload,p_reason);
 END IF;
 v_project:=(p_payload->>'projectId')::uuid;
 IF auth.uid() IS NULL OR NOT public.p6one_authorize(p_tenant,'projects','WRITE','project',v_project) THEN
  RAISE EXCEPTION 'WBS_SAVE_DENIED' USING ERRCODE='42501';
 END IF;
 -- Serialize this project's atomic planning saves; existing RLS remains active.
 PERFORM 1 FROM public.project_projects WHERE id=v_project AND organization_id=p_tenant FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WBS_SAVE_DENIED' USING ERRCODE='42501';END IF;
 SELECT * INTO task_row FROM public.project_tasks t WHERE t.id=p_target AND t.organization_id=p_tenant AND t.project_id=v_project AND t.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'WBS_SAVE_DENIED' USING ERRCODE='42501';END IF;
 IF p_payload->>'expectedUpdatedAt' IS NULL OR task_row.updated_at IS DISTINCT FROM (p_payload->>'expectedUpdatedAt')::timestamptz THEN
  RAISE EXCEPTION 'WBS_VERSION_CONFLICT' USING ERRCODE='40001';
 END IF;
 patch:=p_payload->'patch';
 IF patch?'code' THEN RAISE EXCEPTION 'BUSINESS_REFERENCE_IMMUTABLE' USING ERRCODE='23514';END IF;
 IF jsonb_typeof(patch) IS DISTINCT FROM 'object' OR patch='{}' OR EXISTS(SELECT 1 FROM jsonb_object_keys(patch) k WHERE NOT k=ANY(allowed)) THEN
  RAISE EXCEPTION 'INVALID_WBS_PATCH' USING ERRCODE='22023';
 END IF;
 patched:=jsonb_populate_record(task_row,patch);
 IF btrim(patched.name)='' OR patched.planned_hours<0 OR patched.remaining_hours<0 OR patched.progress_percent NOT BETWEEN 0 AND 100 THEN
  RAISE EXCEPTION 'INVALID_WBS_PATCH' USING ERRCODE='22023';
 END IF;
 IF patched.assignee_employee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employee_overview e WHERE e.id=patched.assignee_employee_id AND e.organization_id=p_tenant) THEN
  RAISE EXCEPTION 'OWNER_SCOPE_MISMATCH' USING ERRCODE='22023';
 END IF;
 desired:=p_payload->'dependencies';
 IF desired IS NOT NULL THEN
  IF jsonb_typeof(desired)<>'array' OR jsonb_array_length(desired)>500 OR jsonb_typeof(p_payload->'expectedDependencies') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'INVALID_PROJECT_DEPENDENCIES' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=v_project AND d.successor_task_id=p_target ORDER BY d.id FOR UPDATE;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'predecessor_task_id',d.predecessor_task_id,'dependency_type',d.dependency_type,'lag_days',d.lag_days,'is_critical',d.is_critical) ORDER BY d.predecessor_task_id),'[]') INTO actual
   FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=v_project AND d.successor_task_id=p_target;
  SELECT coalesce(jsonb_agg(v ORDER BY v->>'predecessor_task_id'),'[]') INTO expected FROM jsonb_array_elements(p_payload->'expectedDependencies') v;
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'WBS_DEPENDENCY_CONFLICT' USING ERRCODE='40001';END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(desired) LOOP
   IF jsonb_typeof(item)='string' THEN predecessor:=(item#>>'{}')::uuid;
   ELSIF jsonb_typeof(item)='object' AND NOT EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE NOT k=ANY(ARRAY['predecessor_task_id','dependency_type','lag_days','is_critical'])) THEN predecessor:=(item->>'predecessor_task_id')::uuid;
   ELSE RAISE EXCEPTION 'INVALID_PROJECT_DEPENDENCIES' USING ERRCODE='22023';END IF;
   IF predecessor IS NULL OR predecessor=p_target OR predecessor=ANY(predecessors) OR NOT EXISTS(SELECT 1 FROM public.project_tasks t WHERE t.id=predecessor AND t.project_id=v_project AND t.organization_id=p_tenant AND t.archived_at IS NULL) THEN
    RAISE EXCEPTION 'PROJECT_DEPENDENCY_SCOPE_MISMATCH' USING ERRCODE='22023';
   END IF;
   predecessors:=array_append(predecessors,predecessor);
  END LOOP;

  SELECT array_agg(requested.id) INTO new_predecessors
  FROM unnest(predecessors) AS requested(id)
  WHERE NOT EXISTS (
   SELECT 1 FROM public.project_dependencies d
   WHERE d.organization_id=p_tenant AND d.project_id=v_project
     AND d.successor_task_id=p_target AND d.predecessor_task_id=requested.id
  );
  IF new_predecessors IS NOT NULL AND EXISTS (
   WITH RECURSIVE downstream(task_id) AS (
    SELECT p_target
    UNION
    SELECT d.successor_task_id
    FROM downstream reached
    JOIN public.project_dependencies d ON d.predecessor_task_id=reached.task_id
    WHERE d.organization_id=p_tenant AND d.project_id=v_project
   )
   SELECT 1 FROM downstream WHERE task_id=ANY(new_predecessors)
  ) THEN
   RAISE EXCEPTION 'WBS_DEPENDENCY_CYCLE' USING ERRCODE='23514';
  END IF;
 END IF;
 SELECT string_agg(format('%I=($1).%I',key,key),',') INTO fields FROM jsonb_object_keys(patch) key;
 EXECUTE format('UPDATE public.project_tasks SET %s,updated_at=clock_timestamp() WHERE id=$2 AND organization_id=$3 AND project_id=$4',fields) USING patched,p_target,p_tenant,v_project;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'WBS_SAVE_DENIED' USING ERRCODE='42501';END IF;
 IF desired IS NOT NULL THEN
  FOR item IN SELECT value FROM jsonb_array_elements(desired) LOOP
   predecessor:=CASE WHEN jsonb_typeof(item)='string' THEN (item#>>'{}')::uuid ELSE (item->>'predecessor_task_id')::uuid END;
   SELECT * INTO link FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=v_project AND d.successor_task_id=p_target AND d.predecessor_task_id=predecessor;
   IF FOUND THEN
    IF jsonb_typeof(item)='object' THEN
     UPDATE public.project_dependencies d SET dependency_type=CASE WHEN item?'dependency_type' THEN item->>'dependency_type' ELSE d.dependency_type END,
      lag_days=CASE WHEN item?'lag_days' THEN (item->>'lag_days')::integer ELSE d.lag_days END,
      is_critical=CASE WHEN item?'is_critical' THEN (item->>'is_critical')::boolean ELSE d.is_critical END
     WHERE d.id=link.id AND (d.dependency_type,d.lag_days,d.is_critical) IS DISTINCT FROM
      (CASE WHEN item?'dependency_type' THEN item->>'dependency_type' ELSE d.dependency_type END,CASE WHEN item?'lag_days' THEN (item->>'lag_days')::integer ELSE d.lag_days END,CASE WHEN item?'is_critical' THEN (item->>'is_critical')::boolean ELSE d.is_critical END);
     GET DIAGNOSTICS affected=ROW_COUNT;changed:=changed+affected;kept:=kept+1-affected;
    ELSE kept:=kept+1;END IF;
   ELSE
    INSERT INTO public.project_dependencies(organization_id,project_id,predecessor_task_id,successor_task_id,dependency_type,lag_days,is_critical)
     VALUES(p_tenant,v_project,predecessor,p_target,coalesce(item->>'dependency_type','FS'),coalesce((item->>'lag_days')::integer,0),coalesce((item->>'is_critical')::boolean,false));
    added:=added+1;
   END IF;
  END LOOP;
  DELETE FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=v_project AND d.successor_task_id=p_target AND NOT d.predecessor_task_id=ANY(predecessors);
  GET DIAGNOSTICS removed=ROW_COUNT;
 END IF;
 RETURN jsonb_build_object('ok',true,'recordId',p_target,'added',added,'updated',changed,'removed',removed,'kept',kept);
END;
$function$;
COMMIT;
