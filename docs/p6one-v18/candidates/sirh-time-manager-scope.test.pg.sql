\set ON_ERROR_STOP on
-- Use the same exact DEMO definitions and isolated PostgreSQL 17 scaffold
-- required by sirh-time-permissive-scope.test.pg.sql.
\ir sirh-time-permissive-scope.test.pg.sql
CREATE ROLE service_role;
\ir sirh-time-permissive-scope.sql

-- Model the actual effective manager RLS: authenticated actors may read their
-- own HR employee row, while an ordinary manager may not read their report.
ALTER TABLE public.hr_employees ADD COLUMN is_active boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.current_hr_employee_id(org uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT e.id FROM public.hr_employees e WHERE e.organization_id=org AND e.user_id=auth.uid() AND e.is_active LIMIT 1
$$;
ALTER TABLE public.hr_employees ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_hr_self_read ON public.hr_employees FOR SELECT TO authenticated
 USING(user_id=auth.uid());

CREATE OR REPLACE FUNCTION public.p6one_authorize(org uuid,module text,permission text,scope text,target uuid)
 RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT module='projects' AND scope='project' AND permission='READ' AND public.is_organization_member(org)
  AND (target='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    OR target='ffffffff-ffff-4fff-8fff-ffffffffffff' AND auth.uid()='11111111-1111-4111-8111-111111111111')
$$;
INSERT INTO public.project_projects VALUES
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','P1','Allowed','active',current_date-10,NULL),
 ('ffffffff-ffff-4fff-8fff-ffffffffffff','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','P2','Without manager project access','active',current_date-10,NULL);
INSERT INTO public.project_staffing_assignments VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active',current_date-10,NULL),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ffffffff-ffff-4fff-8fff-ffffffffffff','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active',current_date-10,NULL);

CREATE FUNCTION public.fixture_manager_time_submit(rid uuid,project uuid) RETURNS uuid[] LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6one_hr_save_time_entries('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  jsonb_build_array(jsonb_build_object('id',rid,'values',
   jsonb_build_object('employee_id','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','canonical_project_id',project,
    'activity_date',current_date-2,'activity_type','project','total_hours',0.25,'production_hours',0.25,
    'status','submitted','validation_manager_status','submitted','submitted_at',clock_timestamp()))))
$$;
CREATE FUNCTION public.fixture_manager_time_attempt(rid uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT jsonb_build_array(jsonb_build_object('id',id,'expected_updated_at',updated_at))
 FROM public.hr_time_activity_entries WHERE id=rid
$$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","aal":"aal2"}',false);
SELECT public.fixture_assert(public.fixture_manager_time_submit('cccc0001-cccc-4ccc-8ccc-cccccccccccc','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')
 =ARRAY['cccc0001-cccc-4ccc-8ccc-cccccccccccc'::uuid],'author submits permitted project');
SELECT public.fixture_assert(public.fixture_manager_time_submit('cccc0002-cccc-4ccc-8ccc-cccccccccccc','ffffffff-ffff-4fff-8fff-ffffffffffff')
 =ARRAY['cccc0002-cccc-4ccc-8ccc-cccccccccccc'::uuid],'author submits separate project');
SELECT set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","aal":"aal2"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_employees WHERE id='aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'manager cannot read raw report');
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'current time policy reproduces manager invisibility');
SELECT public.fixture_assert(public.p6one_hr_can_decide_time('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') IS FALSE,'current decision inherits HR invisibility');
RESET ROLE;

\ir sirh-time-manager-scope.sql
SET ROLE authenticated;
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_employees WHERE id='aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'raw report remains private');
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.hr_time_activity_entries WHERE id='cccc0001-cccc-4ccc-8ccc-cccccccccccc' AND status='submitted'),'manager sees exact submitted time');
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries WHERE id='cccc0002-cccc-4ccc-8ccc-cccccccccccc'),'manager has no access to the second project');
SELECT public.fixture_assert(public.p6one_hr_can_decide_time('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ffffffff-ffff-4fff-8fff-ffffffffffff') IS FALSE,'manager cannot decide out of project scope');
SELECT public.fixture_assert(p6one_hr_time_scope_v112.is_direct_manager('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa') IS FALSE,'private predicate rejects out of tenant');
SELECT set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","aal":"aal1"}',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'AAL1 manager sees no time');
SELECT public.fixture_assert(p6one_hr_time_scope_v112.is_direct_manager('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaa0001-aaaa-4aaa-8aaa-aaaaaaaaaaaa') IS FALSE,'private predicate rejects AAL1');
SELECT set_config('request.jwt.claims','{"sub":"22222222-2222-4222-8222-222222222222","aal":"aal2"}',false);
SELECT public.fixture_assert(public.p6one_hr_decide_time_entries('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 public.fixture_manager_time_attempt('cccc0001-cccc-4ccc-8ccc-cccccccccccc'),'approved')
 =ARRAY['cccc0001-cccc-4ccc-8ccc-cccccccccccc'::uuid],'direct manager approves in canonical RPC under HR RLS');
SELECT public.fixture_assert((SELECT status='approved' AND validation_manager_status='approved'
 AND manager_validated_by=auth.uid() AND total_cost=249.75 AND loaded_hourly_rate=999
 FROM public.hr_time_activity_entries WHERE id='cccc0001-cccc-4ccc-8ccc-cccccccccccc'),'approval preserves actor and historical dated cost');
WITH denied AS (DELETE FROM public.hr_time_activity_entries RETURNING 1)
SELECT public.fixture_assert(count(*)=0,'no delete policy added') FROM denied;
RESET ROLE;
SELECT public.fixture_assert((SELECT count(*)=2 AND count(DISTINCT performed_by)=2 FROM public.hr_audit_logs WHERE entity_id='cccc0001-cccc-4ccc-8ccc-cccccccccccc'),'only author and manager mutations audited');
SELECT public.fixture_assert(NOT has_schema_privilege('anon','p6one_hr_time_scope_v112','USAGE'),'private namespace unavailable to anonymous sessions');
UPDATE public.hr_employees SET is_active=false WHERE id='aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET ROLE authenticated;
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'obsolete hierarchical link grants no access');
RESET ROLE;
UPDATE public.hr_employees SET is_active=true WHERE id='aaaa0002-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SELECT 'RH_TIME_MANAGER_SCOPE_PG17_PASS';

\ir sirh-time-manager-scope-rollback.sql
SELECT public.fixture_assert(to_regnamespace('p6one_hr_time_scope_v112') IS NULL,'rollback removes exact private schema');
SELECT public.fixture_assert((SELECT status='approved' AND total_cost=249.75 FROM public.hr_time_activity_entries WHERE id='cccc0001-cccc-4ccc-8ccc-cccccccccccc'),'rollback preserves approved time and cost');
SELECT public.fixture_assert((SELECT count(*)=2 FROM public.hr_audit_logs WHERE entity_id='cccc0001-cccc-4ccc-8ccc-cccccccccccc'),'rollback preserves audit');
SET ROLE authenticated;
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.hr_time_activity_entries),'rollback restores former time scope');
RESET ROLE;
SELECT 'RH_TIME_MANAGER_SCOPE_ROLLBACK_PASS';
