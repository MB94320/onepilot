\set ON_ERROR_STOP on
\ir admin-access-delegation.test.pg.sql
ALTER TABLE public.project_projects ADD COLUMN archived_at timestamptz;
CREATE SCHEMA p6one_delivery;
CREATE FUNCTION p6one_delivery.governance_command(uuid,text,uuid,uuid,jsonb,text) RETURNS jsonb
LANGUAGE sql AS $$SELECT jsonb_build_object('unmodifiedWorkflow',$2)$$;
GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;
CREATE TABLE public.hr_employee_overview(id uuid,organization_id uuid);
CREATE TABLE public.project_tasks (
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,project_id uuid NOT NULL, name text NOT NULL,
 archived_at timestamptz, updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 planned_hours numeric DEFAULT 0,remaining_hours numeric DEFAULT 0,progress_percent numeric DEFAULT 0,assignee_employee_id uuid
);
CREATE TABLE public.project_dependencies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,project_id uuid NOT NULL,
 predecessor_task_id uuid NOT NULL,successor_task_id uuid NOT NULL,
 dependency_type text NOT NULL DEFAULT 'FS',lag_days integer NOT NULL DEFAULT 0,is_critical boolean NOT NULL DEFAULT false
);
DO $policies$
DECLARE relation text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['project_tasks','project_dependencies'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated',relation);
  EXECUTE format('CREATE POLICY planning_read ON public.%I FOR SELECT TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''READ'',''project'',project_id))',relation);
  EXECUTE format('CREATE POLICY planning_write ON public.%I FOR ALL TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''WRITE'',''project'',project_id)) WITH CHECK (public.p6one_authorize(organization_id,''projects'',''WRITE'',''project'',project_id))',relation);
  EXECUTE format('CREATE POLICY planning_delete_limit ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (public.p6one_authorize(organization_id,''projects'',''WRITE'',''project'',project_id))',relation);
 END LOOP;
END
$policies$;
GRANT SELECT ON public.project_projects TO authenticated;
GRANT SELECT ON public.hr_employee_overview TO authenticated;
GRANT UPDATE (dependency_type,lag_days,is_critical) ON public.project_dependencies TO authenticated;
\ir project-wbs-before-delete.fixture.sql
REVOKE ALL ON FUNCTION public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text) TO authenticated;
\ir project-wbs-delete-boundary.sql

INSERT INTO public.canonical_role_permissions VALUES ('member','projects','WRITE'),('tenant_admin','projects','WRITE'),('tenant_admin','projects','ADMIN');
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,scope_id,effect,starts_at)
 VALUES (:'org',:'member','projects','READ','project',:'project','allow',now()),
 (:'org',:'member','projects','WRITE','project',:'project','allow',now()),
 (:'org',:'admin','projects','WRITE','project',:'project','allow',now()),
 (:'org',:'admin','projects','ADMIN','project',:'project','allow',now());

\set target '74000000-0000-4000-8000-000000000001'
\set predecessor '74000000-0000-4000-8000-000000000002'
\set extra '74000000-0000-4000-8000-000000000003'
\set link '75000000-0000-4000-8000-000000000001'
INSERT INTO public.project_tasks(id,organization_id,project_id,name) VALUES
 (:'target',:'org',:'project','Task'),(:'predecessor',:'org',:'project','Predecessor'),(:'extra',:'org',:'project','Spare task');
INSERT INTO public.project_dependencies(id,organization_id,project_id,predecessor_task_id,successor_task_id)
 VALUES (:'link',:'org',:'project',:'predecessor',:'target');

SELECT public.assert_case(NOT has_function_privilege('anon','public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE')
 AND has_function_privilege('authenticated','public.p6_project_record_command(uuid,text,uuid,uuid,jsonb,text)','EXECUTE'),'RPC ACL preserved');
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
SET fixture.iss = 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
SET fixture.aal='aal2';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','WRITE','project',:'project')
 AND NOT public.p6one_authorize(:'org','projects','ADMIN','project',:'project'),'writer scope without ADMIN');

WITH x AS (DELETE FROM public.project_tasks WHERE id=:'extra' RETURNING id)
SELECT public.assert_case(count(*)=0,'direct task deletion denied') FROM x;
WITH x AS (DELETE FROM public.project_dependencies WHERE id=:'link' RETURNING id)
SELECT public.assert_case(count(*)=0,'direct dependency deletion denied') FROM x;

SELECT jsonb_build_object('projectId',:'project','patch',jsonb_build_object('name','Must not be applied'),
 'expectedUpdatedAt',t.updated_at,'dependencies','[]'::jsonb,
 'expectedDependencies',jsonb_build_array(jsonb_build_object('id',d.id,'predecessor_task_id',d.predecessor_task_id,
 'dependency_type',d.dependency_type,'lag_days',d.lag_days,'is_critical',d.is_critical))) AS remove_request
 FROM public.project_tasks t JOIN public.project_dependencies d ON d.successor_task_id=t.id WHERE d.id=:'link' \gset
SELECT public.assert_throws(format('SELECT public.p6_project_record_command(%L,%L,%L,%L,%L,%L)',:'org','wbs_task_save',
 :'extra',:'target',:'remove_request','Fixture tested'), '42501');
SELECT public.assert_case((SELECT name FROM public.project_tasks WHERE id=:'target')='Task'
 AND EXISTS(SELECT FROM public.project_dependencies WHERE id=:'link'),'mixed edit and removal rolls back both');
SELECT public.assert_case((public.p6_project_record_command(:'org','wbs_task_save',:'extra',:'target',
 (:'remove_request'::jsonb-'dependencies'-'expectedDependencies')||jsonb_build_object('patch',jsonb_build_object('name','Updated')),
 'Fixture edit')->>'ok')::boolean,'same writer edits task without removing dependencies');
SELECT public.assert_throws(format('UPDATE public.project_dependencies SET predecessor_task_id=%L WHERE id=%L',:'extra',:'link'),'42501');
UPDATE public.project_dependencies SET lag_days=2 WHERE id=:'link';
SELECT public.assert_case((SELECT lag_days FROM public.project_dependencies WHERE id=:'link')=2,'same writer edits relationship metadata');

SET fixture.uid = '20000000-0000-4000-8000-000000000003';
SET fixture.session = '30000000-0000-4000-8000-000000000003';
SELECT public.assert_case(public.p6one_authorize(:'org','projects','ADMIN','project',:'project')
 AND NOT public.p6one_authorize(:'outside','projects','ADMIN','project',:'project'),'ADMIN bounded to tenant');
SELECT jsonb_build_object('expectedUpdatedAt',t.updated_at,
 'expectedDependencies',jsonb_build_array(jsonb_build_object('id',d.id,'predecessor_task_id',d.predecessor_task_id,
 'dependency_type',d.dependency_type,'lag_days',d.lag_days,'is_critical',d.is_critical))) AS updated_baseline
 FROM public.project_tasks t JOIN public.project_dependencies d ON d.successor_task_id=t.id WHERE d.id=:'link' \gset
SELECT public.assert_case((public.p6_project_record_command(:'org','wbs_task_save',:'extra',:'target',
  :'remove_request'::jsonb || :'updated_baseline'::jsonb,'Fixture qualified removal')->>'removed')::int=1,'scoped administrator can save and remove dependency atomically');
SELECT public.assert_case((public.p6_project_record_command(:'org','SAVE_PROJECT_RECORD',:'extra',:'target','{}','Fixture governance')->>'unmodifiedWorkflow')='SAVE_PROJECT_RECORD','non-WBS operation still forwarded');

RESET ROLE;
\ir project-wbs-delete-boundary-rollback.sql
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000002';
SET fixture.session = '30000000-0000-4000-8000-000000000002';
WITH x AS (DELETE FROM public.project_tasks WHERE id=:'extra' RETURNING id)
SELECT public.assert_case(count(*)=1,'rollback restores historical rule') FROM x;
SELECT public.assert_case(NOT EXISTS(SELECT FROM public.project_dependencies WHERE id=:'link'),'rollback does not restore removed data');
RESET ROLE;
SELECT 'PROJECT_WBS_DELETE_BOUNDARY_ISOLATED_PASS' AS proof;
