\set ON_ERROR_STOP on
-- Run only in fresh PostgreSQL 17. Load the six read-only DEMO definitions
-- into time-demo-functions.sql beside this fixture, with the hashes pinned by
-- the candidate. The authentication and membership inputs below are synthetic.
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT (auth.jwt()->>'sub')::uuid$$;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text);
CREATE TABLE public.hr_employees(id uuid,organization_id uuid,user_id uuid,manager_employee_id uuid);
CREATE FUNCTION public.is_organization_member(org uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=org AND m.user_id=auth.uid() AND m.status='active')
$$;
CREATE FUNCTION public.current_hr_employee_id(org uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT id FROM public.hr_employees WHERE organization_id=org AND user_id=auth.uid()
$$;
CREATE FUNCTION public.p6one_authorize(org uuid,module text,permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.organization_members m WHERE m.organization_id=org
  AND m.user_id=auth.uid() AND m.status='active' AND module='resources'
  AND (permission IN ('READ','WRITE') OR permission='VALIDATE' AND m.role IN ('manager','owner')))
$$;
CREATE FUNCTION public.p6one_authorize(org uuid,module text,permission text,scope text,target uuid)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT module='projects' AND scope='project' AND permission='READ' AND public.is_organization_member(org)
  AND target='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
$$;
CREATE FUNCTION public.fixture_assert(value boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
 BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'fixture failed: %',label; END IF; END
$$;
CREATE FUNCTION public.fixture_refused(query text, expected text DEFAULT '42501') RETURNS boolean LANGUAGE plpgsql AS $$
 BEGIN EXECUTE query; RETURN false; EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE=expected; END
$$;
CREATE TABLE public.projects(id uuid,organization_id uuid);
CREATE TABLE public.project_projects(id uuid,organization_id uuid,code text,name text,status text,start_date date,end_date date);
CREATE TABLE public.project_staffing_assignments(organization_id uuid,project_id uuid,employee_id uuid,assignment_status text,start_date date,end_date date);
CREATE TABLE public.hr_employee_contracts(id uuid,organization_id uuid,employee_id uuid,status text,is_primary boolean,start_date date,end_date date,loaded_hourly_cost numeric,cost_currency text);
CREATE TABLE public.hr_audit_logs(organization_id uuid,employee_id uuid,entity_type text,entity_id uuid,action text,old_values jsonb,new_values jsonb,performed_by uuid,performed_at timestamptz,metadata jsonb);
CREATE TABLE public.hr_time_activity_entries(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,employee_id uuid NOT NULL,project_id uuid,canonical_project_id uuid,
 activity_date date,activity_type text,project_number text,project_designation text,project_status text,
 project_start_date date,project_end_date date,
 status text,validation_manager_status text,time_entry_status text,
 created_by uuid,updated_by uuid,created_at timestamptz,updated_at timestamptz,archived_at timestamptz,submitted_at timestamptz,
 validation_manager_comment text,manager_rejection_reason text,manager_rejected_at timestamptz,manager_validated_at timestamptz,manager_validated_by uuid,
 total_hours numeric,duration_hours numeric,avv_hours numeric DEFAULT 0,management_hours numeric DEFAULT 0,
 production_hours numeric DEFAULT 0,rework_hours numeric DEFAULT 0,training_hours numeric DEFAULT 0,intercontract_hours numeric DEFAULT 0,
 cost_contract_id uuid,cost_currency text,cost_reference_recorded_at timestamptz,loaded_hourly_rate numeric,
 avv_cost numeric,management_cost numeric,production_cost numeric,rework_cost numeric,training_cost numeric,intercontract_cost numeric,total_cost numeric,
 purchase_cost numeric DEFAULT 0,expense_cost numeric DEFAULT 0,purchase_currency text,expense_currency text,comments text
);
GRANT SELECT ON public.organization_members,public.hr_employees,public.hr_employee_contracts,public.projects,
 public.project_projects,public.project_staffing_assignments TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.hr_time_activity_entries TO authenticated;
ALTER TABLE public.hr_time_activity_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY rh_time_read_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR SELECT TO authenticated USING(public.p6one_authorize(organization_id,'resources','READ'));
CREATE POLICY rh_time_insert_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
CREATE POLICY rh_time_update_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.p6one_authorize(organization_id,'resources','WRITE')) WITH CHECK(public.p6one_authorize(organization_id,'resources','WRITE'));
CREATE POLICY rh_time_delete_boundary ON public.hr_time_activity_entries AS RESTRICTIVE FOR DELETE TO authenticated USING(public.p6one_authorize(organization_id,'resources','WRITE'));
\ir time-demo-functions.sql
CREATE TRIGGER rh_canonical_time_boundary BEFORE INSERT OR UPDATE OR DELETE ON public.hr_time_activity_entries FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_canonical_time_boundary();
CREATE TRIGGER p6one_hr_time_transition_guard BEFORE UPDATE ON public.hr_time_activity_entries FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_time_transition_guard();
CREATE TRIGGER rh_canonical_time_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_time_activity_entries FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_time_audit();
INSERT INTO public.organization_members VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','member','active'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','manager','active'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','member','active'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','44444444-4444-4444-8444-444444444444','owner','active');
INSERT INTO public.hr_employees VALUES
 ('aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222',NULL),
 ('aaaa0003-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333',NULL);
INSERT INTO public.hr_employee_contracts VALUES
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active',true,current_date-30,NULL,80,'EUR');
CREATE FUNCTION public.fixture_save(tenant uuid DEFAULT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 subject uuid DEFAULT 'aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa',rid uuid DEFAULT 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')
RETURNS uuid[] LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6one_hr_save_time_entries(tenant,jsonb_build_array(jsonb_build_object('id',rid,'values',
  jsonb_build_object('employee_id',subject,'activity_date',(current_date-2),'activity_type','intercontract',
   'total_hours',0.25,'intercontract_hours',0.25,'status','draft','validation_manager_status','draft'))))
$$;
CREATE FUNCTION public.fixture_commands() RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT jsonb_build_array(jsonb_build_object('id',id,'expected_updated_at',updated_at))
 FROM public.hr_time_activity_entries WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'
$$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal2"}',false);
SELECT public.fixture_assert(public.fixture_refused('SELECT public.fixture_save()'),'original boundaries reproduce insert 42501');
RESET ROLE;
\ir sirh-time-permissive-scope.sql

SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal1"}',false);
SELECT public.fixture_assert(public.fixture_refused('SELECT public.fixture_save()'),'AAL1 denied even as member');
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal2"}',false);
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.fixture_save(subject=>'aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$),'author cannot create for manager');
SELECT public.fixture_assert(public.fixture_save()=ARRAY['cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid],'author creates draft');
SELECT public.fixture_assert((SELECT status='draft' AND total_cost=20 AND cost_currency='EUR' FROM public.hr_time_activity_entries),'draft reads original dated cost');
WITH attempt AS (DELETE FROM public.hr_time_activity_entries RETURNING 1) SELECT public.fixture_assert(count(*)=0,'draft visible but delete not opened') FROM attempt;
SELECT public.fixture_assert(public.p6one_hr_save_time_entries('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 jsonb_build_array(public.fixture_commands()->0||jsonb_build_object('values',jsonb_build_object(
 'status','submitted','validation_manager_status','submitted','submitted_at',clock_timestamp()))))
 =ARRAY['cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid],'author submits via canonical CAS');
SELECT public.fixture_assert(public.fixture_refused($$SELECT public.p6one_hr_decide_time_entries(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',public.fixture_commands(),'approved')$$),'self approval denied');

SELECT set_config('request.jwt.claims','{"sub":"33333333-3333-4333-8333-333333333333","aal":"aal2"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'unrelated same-tenant member cannot read');
SELECT set_config('request.jwt.claims','{"sub":"44444444-4444-4444-8444-444444444444","aal":"aal2"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'other tenant owner cannot read');
SELECT public.fixture_assert(public.fixture_refused('SELECT public.fixture_save()'),'other tenant owner cannot write');
RESET ROLE;

UPDATE public.hr_employee_contracts SET loaded_hourly_cost=999;
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","aal":"aal1"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'AAL1 manager cannot read');
SELECT set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","aal":"aal2"}',false);
SELECT public.fixture_assert(public.p6one_hr_decide_time_entries(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',public.fixture_commands(),'approved')
 =ARRAY['cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid],'independent manager approves');
SELECT public.fixture_assert((SELECT status='approved' AND validation_manager_status='approved'
 AND manager_validated_by=auth.uid() AND total_cost=20 AND loaded_hourly_rate=80 AND cost_currency='EUR'
 FROM public.hr_time_activity_entries),'approval preserves dated snapshot and actor');
WITH attempt AS (UPDATE public.hr_time_activity_entries SET comments='Changed' RETURNING 1)
 SELECT public.fixture_assert(count(*)=0,'approved row immutable') FROM attempt;
RESET ROLE;
SELECT public.fixture_assert((SELECT count(*)=3 AND count(DISTINCT performed_by)=2 FROM public.hr_audit_logs),'create, submit and decide audited');
SELECT public.fixture_assert((SELECT count(*)=4 FROM pg_policy WHERE polrelid='public.hr_time_activity_entries'::regclass AND NOT polpermissive),'four restrictive policies remain');
SELECT 'RH_TIME_CANONICAL_RLS_PG17_PASS';

\ir sirh-time-permissive-scope-rollback.sql
SELECT public.fixture_assert((SELECT count(*)=1 AND max(total_cost)=20 FROM public.hr_time_activity_entries),'rollback preserves approved source');
SELECT public.fixture_assert((SELECT count(*)=3 FROM public.hr_audit_logs),'rollback preserves audit');
SET ROLE authenticated;
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'rollback restores exact closed route');
RESET ROLE;
SELECT 'RH_TIME_CANONICAL_RLS_ROLLBACK_PASS';
