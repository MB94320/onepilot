-- Standalone PostgreSQL fixture. Run only in a fresh disposable cluster.
-- Replace the two comments marked APPLY/RESTORE with the corresponding SQL.
-- For postgres --single -j put a blank line after each top-level statement.
-- The standalone backend demonstrates scope predicates and the RPC's mocked
-- authorization decision. Verify effective RLS separately via a normal session.
CREATE SCHEMA auth;

CREATE SCHEMA p6one_delivery;

CREATE ROLE qa_wbs_writer;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '40000000-0000-4000-8000-000000000001'::uuid $$;

CREATE FUNCTION public.p6one_authorize(tenant uuid, area text, mode text, scope text, project uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT tenant::text=current_setting('qa.tenant') AND area='projects' AND mode='WRITE'
    AND scope='project' AND project::text=current_setting('qa.project')
    AND current_setting('qa.write')='true';
$$;

CREATE FUNCTION p6one_delivery.governance_command(uuid,text,uuid,uuid,jsonb,text)
RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"delegated":true}'::jsonb $$;

CREATE TABLE public.project_projects(id uuid PRIMARY KEY, organization_id uuid NOT NULL);

CREATE TABLE public.project_tasks(
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, project_id uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT '2026-11-14T12:00:00Z',
 archived_at timestamptz, name text NOT NULL, description text,
 planned_hours numeric DEFAULT 0, remaining_hours numeric DEFAULT 0,
 progress_percent numeric DEFAULT 0, assignee_employee_id uuid
);

CREATE TABLE public.project_dependencies(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL, project_id uuid NOT NULL,
 predecessor_task_id uuid NOT NULL REFERENCES public.project_tasks, successor_task_id uuid NOT NULL REFERENCES public.project_tasks,
 dependency_type text NOT NULL DEFAULT 'FS', lag_days integer NOT NULL DEFAULT 0, is_critical boolean NOT NULL DEFAULT false,
 UNIQUE (organization_id,predecessor_task_id,successor_task_id)
);

CREATE TABLE public.hr_employee_overview(id uuid, organization_id uuid);

GRANT USAGE ON SCHEMA auth,p6one_delivery TO qa_wbs_writer;

GRANT SELECT,UPDATE ON public.project_projects,public.project_tasks TO qa_wbs_writer;

GRANT SELECT,INSERT,UPDATE,DELETE ON public.project_dependencies TO qa_wbs_writer;

GRANT SELECT ON public.hr_employee_overview TO qa_wbs_writer;

ALTER TABLE public.project_dependencies ENABLE ROW LEVEL SECURITY;

CREATE POLICY dependency_fixture_tenant ON public.project_dependencies TO qa_wbs_writer
USING (organization_id::text=current_setting('qa.tenant')) WITH CHECK (organization_id::text=current_setting('qa.tenant'));

-- APPLY

DO $fixtures$
DECLARE
 tenant uuid:='10000000-0000-4000-8000-000000000001';
 project uuid:='20000000-0000-4000-8000-000000000001';
 foreign_tenant uuid:='10000000-0000-4000-8000-000000000002';
 other_project uuid:='20000000-0000-4000-8000-000000000002';
 a uuid:='30000000-0000-4000-8000-000000000001';
 b uuid:='30000000-0000-4000-8000-000000000002';
 c uuid:='30000000-0000-4000-8000-000000000003';
 d uuid:='30000000-0000-4000-8000-000000000004';
 e uuid:='30000000-0000-4000-8000-000000000005';
BEGIN
 INSERT INTO public.project_projects VALUES(project,tenant),(other_project,foreign_tenant);
 INSERT INTO public.project_tasks(id,organization_id,project_id,name)
 VALUES(a,tenant,project,'A'),(b,tenant,project,'B'),(c,tenant,project,'C'),(d,tenant,project,'D'),(e,tenant,project,'E');
 INSERT INTO public.project_dependencies(organization_id,project_id,predecessor_task_id,successor_task_id)
 VALUES(tenant,project,a,b),(tenant,project,b,c),
       (tenant,other_project,a,d),(foreign_tenant,other_project,a,d),
       (tenant,project,d,e),(tenant,project,e,d);
END $fixtures$;

SET ROLE qa_wbs_writer;

SET qa.tenant='10000000-0000-4000-8000-000000000001';

SET qa.project='20000000-0000-4000-8000-000000000001';

SET qa.write='true';

DO $cases$
DECLARE
 tenant uuid:=current_setting('qa.tenant')::uuid;
 project uuid:=current_setting('qa.project')::uuid;
 a uuid:='30000000-0000-4000-8000-000000000001';
 b uuid:='30000000-0000-4000-8000-000000000002';
 c uuid:='30000000-0000-4000-8000-000000000003';
 d uuid:='30000000-0000-4000-8000-000000000004';
 e uuid:='30000000-0000-4000-8000-000000000005';
 desired uuid; version timestamptz; result jsonb; baseline jsonb;
BEGIN
 SELECT updated_at INTO STRICT version FROM public.project_tasks WHERE id=a;
 FOREACH desired IN ARRAY ARRAY[b,c] LOOP
  BEGIN
   PERFORM public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),a,
    jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'dependencies',jsonb_build_array(desired),'expectedDependencies','[]'::jsonb,'patch',jsonb_build_object('name','Cycle')),'fixture');
   RAISE EXCEPTION 'EXPECTED_CYCLE_REFUSAL';
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM<>'WBS_DEPENDENCY_CYCLE' THEN RAISE; END IF;
  END;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.project_dependencies WHERE successor_task_id=a) OR
    (SELECT name FROM public.project_tasks WHERE id=a)<>'A' THEN RAISE EXCEPTION 'CYCLE_CHANGED_RECORD'; END IF;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),a,
    jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'dependencies',jsonb_build_array(d),'expectedDependencies','[]'::jsonb,'patch',jsonb_build_object('name','Accepted')),'fixture');
 IF result->>'added'<>'1' OR (SELECT name FROM public.project_tasks WHERE id=a)<>'Accepted' THEN RAISE EXCEPTION 'VALID_LINK_MISSING'; END IF;
 SELECT updated_at INTO STRICT version FROM public.project_tasks WHERE id=d;
 SELECT jsonb_build_array(jsonb_build_object('id',id,'predecessor_task_id',predecessor_task_id,
    'dependency_type',dependency_type,'lag_days',lag_days,'is_critical',is_critical)) INTO STRICT baseline
 FROM public.project_dependencies WHERE successor_task_id=d AND predecessor_task_id=e AND project_id=project;
 result:=public.p6_project_record_command(tenant,'wbs_task_save',gen_random_uuid(),d,
    jsonb_build_object('projectId',project,'expectedUpdatedAt',version,'dependencies','[]'::jsonb,'expectedDependencies',baseline,'patch',jsonb_build_object('name','Repaired')),'fixture');
 IF result->>'removed'<>'1' THEN RAISE EXCEPTION 'HISTORICAL_CYCLE_NOT_REMOVABLE'; END IF;
 IF public.p6_project_record_command(tenant,'other',gen_random_uuid(),a,'{}','fixture')->>'delegated'<>'true' THEN RAISE EXCEPTION 'INCORRECT_DELEGATION'; END IF;
END $cases$;

SET qa.write='false';

DO $deny$
BEGIN
 BEGIN
  PERFORM public.p6_project_record_command(current_setting('qa.tenant')::uuid,'wbs_task_save',gen_random_uuid(),gen_random_uuid(),
    jsonb_build_object('projectId',current_setting('qa.project')),'fixture');
  RAISE EXCEPTION 'EXPECTED_SCOPE_DENIAL';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'WBS_SAVE_DENIED' THEN RAISE; END IF;
 END;
END $deny$;

RESET ROLE;

-- RESTORE

DO $done$
BEGIN
 IF pg_get_functiondef('public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)'::regprocedure) LIKE '%WBS_DEPENDENCY_CYCLE%' THEN
  RAISE EXCEPTION 'ROLLBACK_DID_NOT_RESTORE';
 END IF;
END $done$;

SELECT 'WBS_CYCLE_FIXTURE_PASS';
