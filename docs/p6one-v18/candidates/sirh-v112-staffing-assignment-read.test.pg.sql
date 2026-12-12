\set ON_ERROR_STOP on
DO $roles$
DECLARE name text;
BEGIN
 FOREACH name IN ARRAY ARRAY['authenticated','anon','service_role'] LOOP
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname=name) THEN
   EXECUTE format('CREATE ROLE %I',name);
  END IF;
 END LOOP;
END
$roles$;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_staffing_private;
CREATE SCHEMA fixture;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT auth.uid() WHERE current_setting('fixture.session',true)='active'
$$;
CREATE TABLE fixture.members(tenant uuid,actor uuid,role text,resources_read boolean,PRIMARY KEY(tenant,actor));
CREATE TABLE fixture.project_access(tenant uuid,actor uuid,project uuid,write boolean,PRIMARY KEY(tenant,actor,project));
CREATE TABLE public.project_projects(organization_id uuid,id uuid,archived_at timestamptz,PRIMARY KEY(organization_id,id));
CREATE TABLE public.hr_employees(organization_id uuid,id uuid,user_id uuid,manager_employee_id uuid,PRIMARY KEY(organization_id,id));
CREATE TABLE public.project_staffing_assignments(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,project_id uuid NOT NULL,employee_id uuid NOT NULL,
 staffing_need_id uuid,task_id uuid,function_id uuid,assignment_status text,start_date date,end_date date,
 planned_hours numeric,allocation_percent numeric,assignment_reason text,updated_at timestamptz,
 planned_hourly_cost numeric,planned_daily_rate numeric,iso9001_decision_trace jsonb
);
CREATE FUNCTION public.is_organization_member(p_organization_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM fixture.members WHERE tenant=p_organization_id AND actor=auth.uid())
$$;
CREATE FUNCTION public.current_organization_role(p_organization_id uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT role FROM fixture.members WHERE tenant=p_organization_id AND actor=auth.uid()
$$;
CREATE FUNCTION public.current_hr_employee_id(p_organization_id uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT id FROM public.hr_employees WHERE organization_id=p_organization_id AND user_id=auth.uid()
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_action text,p_scope text,p_scope_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE
  WHEN p_module='resources' AND p_scope='tenant' AND p_action='READ' THEN EXISTS(
   SELECT FROM fixture.members WHERE tenant=p_tenant AND actor=auth.uid() AND resources_read)
  WHEN p_module='resources' AND (p_action='ADMIN' OR p_scope='reporting') THEN
   public.current_organization_role(p_tenant) IN ('tenant_owner','tenant_admin')
  WHEN p_module='projects' AND p_scope='project' AND p_action='READ' THEN EXISTS(
   SELECT FROM fixture.project_access WHERE tenant=p_tenant AND actor=auth.uid() AND project=p_scope_id)
  ELSE false
 END
$$;
CREATE FUNCTION p6one_staffing_private.can_manage_project_assignment(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM fixture.project_access WHERE tenant=p_tenant AND actor=auth.uid() AND project=p_project AND write)
$$;

ALTER TABLE public.project_staffing_assignments ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.project_staffing_assignments TO authenticated;
CREATE POLICY demo_nexa_staffing_select ON public.project_staffing_assignments FOR SELECT TO authenticated
 USING (id='50000000-0000-4000-8000-000000000001');
CREATE POLICY demo_nexa_staffing_insert ON public.project_staffing_assignments FOR INSERT TO authenticated
 WITH CHECK (id='50000000-0000-4000-8000-000000000001');
CREATE FUNCTION fixture.expect(p_check boolean) RETURNS void LANGUAGE plpgsql AS $$
 BEGIN IF p_check IS NOT TRUE THEN RAISE EXCEPTION 'STAFFING_READ_ASSERTION_FAILED'; END IF; END
$$;
GRANT USAGE ON SCHEMA fixture TO authenticated;

INSERT INTO fixture.members VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','member',true),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','member',true),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','manager',true),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','member',false),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','tenant_admin',true);
INSERT INTO public.project_projects VALUES
 ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',null),
 ('10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002',null),
 ('10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001',null);
INSERT INTO fixture.project_access
 SELECT tenant,actor,'30000000-0000-4000-8000-000000000001'::uuid,actor='20000000-0000-4000-8000-000000000001' FROM fixture.members;
INSERT INTO public.hr_employees VALUES
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002',null,null),
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003',null),
 ('10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001',null,null);
INSERT INTO public.project_staffing_assignments(id,organization_id,project_id,employee_id,staffing_need_id,assignment_status,start_date,end_date,planned_hours,allocation_percent,planned_hourly_cost,planned_daily_rate,iso9001_decision_trace)
 VALUES
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002',null,'planned','2027-01-01','2027-01-03',8,0.5,50,800,'{}'),
 ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','planned','2027-03-01','2027-03-05',2,0.5,100,900,'{}'),
 ('50000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001',null,'planned','2027-03-01','2027-03-05',3,0.5,150,950,'{}'),
 ('50000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',null,'planned','2027-03-01','2027-03-05',4,0.5,200,1000,'{}');
\ir sirh-v112-staffing-assignment-read.sql
SELECT fixture.expect(NOT has_function_privilege('anon','public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date)','EXECUTE'));
SELECT fixture.expect(NOT has_function_privilege('service_role','public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date)','EXECUTE'));

SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
SET fixture.session='active';
SELECT fixture.expect((SELECT count(*) FROM public.project_staffing_assignments)=1);
SELECT fixture.expect((SELECT count(*) FROM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001'))=2);
SELECT fixture.expect((SELECT count(*)=1 AND min(planned_hours)=2 AND bool_and(
 NOT (to_jsonb(a) ?| ARRAY['planned_hourly_cost','planned_daily_rate','iso9001_decision_trace']))
 FROM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001',
 p_need_id=>'60000000-0000-4000-8000-000000000001',p_from=>'2027-03-01',p_to=>'2027-03-05') a));
SELECT fixture.expect((SELECT count(*) FROM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001',
 p_assignment_id=>'50000000-0000-4000-8000-000000000002',p_to=>'2027-02-28',p_from=>'2027-02-01'))=0);
DO $checks$
BEGIN
 BEGIN
  PERFORM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'CROSS_TENANT_READ_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.project_staffing_assignments SET planned_hours=99 WHERE id='50000000-0000-4000-8000-000000000001';
 IF FOUND THEN RAISE EXCEPTION 'DIRECT_UPDATE_ALLOWED'; END IF;
 DELETE FROM public.project_staffing_assignments WHERE id='50000000-0000-4000-8000-000000000001';
 IF FOUND THEN RAISE EXCEPTION 'DIRECT_DELETE_ALLOWED'; END IF;
END
$checks$;

SET fixture.uid='20000000-0000-4000-8000-000000000002';
SELECT fixture.expect((SELECT count(*)=1 AND min(planned_hours)=2 FROM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001')));
SET fixture.uid='20000000-0000-4000-8000-000000000003';
SELECT fixture.expect((SELECT count(*)=1 AND min(planned_hours)=2 FROM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001')));
SET fixture.uid='20000000-0000-4000-8000-000000000005';
SELECT fixture.expect((SELECT count(*) FROM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001'))=2);
DO $checks$
BEGIN
 FOR scenario IN 1..3 LOOP
  PERFORM set_config('fixture.aal',CASE WHEN scenario=1 THEN 'aal1' ELSE 'aal2' END,true);
  PERFORM set_config('fixture.session',CASE WHEN scenario=2 THEN 'revoked' ELSE 'active' END,true);
  PERFORM set_config('fixture.uid',CASE WHEN scenario=3 THEN '20000000-0000-4000-8000-000000000004' ELSE '20000000-0000-4000-8000-000000000005' END,true);
  BEGIN
   PERFORM public.p6one_hr_staffing_assignment_read('10000000-0000-4000-8000-000000000001');
   RAISE EXCEPTION 'INVALID_SESSION_OR_RH_RIGHT_ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END
$checks$;

RESET ROLE;
\ir sirh-v112-staffing-assignment-read-rollback.sql
SELECT fixture.expect(to_regprocedure('public.p6one_hr_staffing_assignment_read(uuid,uuid,uuid,uuid,uuid,date,date)') IS NULL);
SELECT fixture.expect((SELECT count(*) FROM public.project_staffing_assignments)=4);
SELECT fixture.expect((SELECT count(*) FROM pg_policies WHERE tablename='project_staffing_assignments')=2);
SELECT 'SIRH_STAFFING_ASSIGNMENT_READ_PG_PASS';
