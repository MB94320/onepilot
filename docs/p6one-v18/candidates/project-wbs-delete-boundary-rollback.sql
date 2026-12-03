-- Unapplied candidate for Supabase DEMO. Restores the observed WRITE-only boundary and RPC definition; it does not restore deleted rows.
BEGIN;
DO $boundary$
DECLARE
 relation regclass;
 source text;
BEGIN
 IF has_table_privilege('authenticated','public.project_dependencies','UPDATE')
    OR EXISTS (
      SELECT FROM pg_attribute a
      WHERE a.attrelid='public.project_dependencies'::regclass
        AND a.attnum>0 AND NOT a.attisdropped
        AND has_column_privilege('authenticated',a.attrelid,a.attnum,'UPDATE')
           IS DISTINCT FROM (a.attname IN ('dependency_type','lag_days','is_critical'))
    ) THEN RAISE EXCEPTION 'WBS_DELETE_BOUNDARY_ACL_DRIFT'; END IF;
 GRANT UPDATE ON public.project_dependencies TO authenticated;
 source := pg_get_functiondef('public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure);
 IF md5(source) IS DISTINCT FROM 'e07e4ef259000f07c844b00a1baadaa4' THEN
  RAISE EXCEPTION 'WBS_DELETE_BOUNDARY_FUNCTION_DRIFT';
 END IF;
 FOREACH relation IN ARRAY ARRAY['public.project_tasks'::regclass,'public.project_dependencies'::regclass] LOOP
  IF NOT EXISTS (
   SELECT FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
   WHERE p.polrelid=relation AND p.polname='planning_delete_limit'
     AND p.polcmd='d' AND NOT p.polpermissive AND c.relrowsecurity
     AND p.polroles=ARRAY[(SELECT oid FROM pg_roles WHERE rolname='authenticated')]
     AND pg_get_expr(p.polqual,p.polrelid)='(p6one_authorize(organization_id, ''projects''::text, ''WRITE''::text, ''project''::text, project_id) AND p6one_authorize(organization_id, ''projects''::text, ''ADMIN''::text, ''project''::text, project_id))'
  ) THEN RAISE EXCEPTION 'WBS_DELETE_BOUNDARY_POLICY_DRIFT: %',relation; END IF;
  EXECUTE format('ALTER POLICY planning_delete_limit ON %s USING (%s)',relation,
   $predicate$public.p6one_authorize(organization_id, 'projects'::text, 'WRITE'::text, 'project'::text, project_id)$predicate$);
 END LOOP;
 source := replace(source, $before$  IF expected_removed>0 THEN
   DELETE FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=v_project AND d.successor_task_id=p_target AND NOT d.predecessor_task_id=ANY(predecessors);
   GET DIAGNOSTICS removed=ROW_COUNT;
   IF removed<>expected_removed THEN RAISE EXCEPTION 'WBS_DEPENDENCY_CONFLICT' USING ERRCODE='PT409'; END IF;
  END IF;$before$, $after$  DELETE FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=v_project AND d.successor_task_id=p_target AND NOT d.predecessor_task_id=ANY(predecessors);
  GET DIAGNOSTICS removed=ROW_COUNT;$after$);
 source := replace(source, $before$  END LOOP;
  SELECT count(*) INTO expected_removed
  FROM jsonb_array_elements(actual) edge
  WHERE NOT (edge->>'predecessor_task_id')::uuid = ANY(predecessors);
  IF expected_removed>0
     AND public.p6one_authorize(p_tenant,'projects','ADMIN','project',v_project) IS NOT TRUE THEN
   RAISE EXCEPTION 'WBS_DEPENDENCY_REMOVAL_DENIED' USING ERRCODE='42501';
  END IF;
 END IF;
 SELECT string_agg$before$, $after$  END LOOP;
 END IF;
 SELECT string_agg$after$);
 source := replace(source, $before$fields text; affected integer; added integer:=0; changed integer:=0; removed integer:=0; kept integer:=0; expected_removed integer:=0;$before$, $after$fields text; affected integer; added integer:=0; changed integer:=0; removed integer:=0; kept integer:=0;$after$);
 IF md5(source) IS DISTINCT FROM '78572d0a7b939e90bf58f3af6c92c80c' THEN
  RAISE EXCEPTION 'WBS_DELETE_BOUNDARY_PATCH_DRIFT';
 END IF;
 EXECUTE source;
END
$boundary$;
NOTIFY pgrst,'reload schema';
COMMIT;
