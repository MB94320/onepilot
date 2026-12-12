-- Run after the isolated HR audit/action fixture and base owner candidate.
-- Match the hosted asymmetry: permissive SELECT/UPDATE admit a single ASTERIA project fixture.
-- The restrictive HR rules are the actual migration, unchanged.
DROP POLICY fixture_access ON public.project_actions;
CREATE POLICY demo360_asteria_risk_action_select ON public.project_actions FOR SELECT TO authenticated
 USING (organization_id='d3600000-0000-4000-8001-000000000000'
  AND project_id='d6165811-4fe4-43ee-ac8c-1c5210642d9d' AND origin_type='risk' AND archived_at IS NULL);
CREATE POLICY demo360_asteria_risk_action_update ON public.project_actions FOR UPDATE TO authenticated
 USING (organization_id='d3600000-0000-4000-8001-000000000000'
  AND project_id='d6165811-4fe4-43ee-ac8c-1c5210642d9d' AND origin_type='risk' AND archived_at IS NULL);

CREATE ROLE p6one_hr_reporting_reader NOLOGIN NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO p6one_hr_reporting_reader;
GRANT SELECT ON public.fixture_qms_roster TO p6one_hr_reporting_reader;
CREATE POLICY fixture_rh_directory_read ON public.fixture_qms_roster FOR SELECT TO p6one_hr_reporting_reader
 USING(organization_id='bbb00000-0000-0000-0000-000000000001' AND employee_id<>'fff00000-0000-0000-0000-000000000005');
CREATE VIEW public.p6_hr_safe_directory WITH (security_barrier=true) AS
 SELECT employee_id AS id,organization_id,employee_number,
  split_part(full_name,' ',1) AS first_name,substring(full_name from position(' ' in full_name)+1) AS last_name,
  employment_status,is_active FROM public.fixture_qms_roster;
ALTER VIEW public.p6_hr_safe_directory OWNER TO p6one_hr_reporting_reader;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
DO $before$
DECLARE
 tenant uuid := 'bbb00000-0000-0000-0000-000000000001';
 audit uuid := 'ccc00000-0000-0000-0000-000000000001';
 action_id uuid := 'eee00000-0000-0000-0000-000000000001';
BEGIN
 IF public.p6one_hr_audit_action_access(tenant,true) IS NOT TRUE
 OR public.p6one_hr_audit_actions_read(tenant,audit)->'actions'->0->>'id' IS DISTINCT FROM action_id::text
 OR EXISTS(SELECT 1 FROM public.project_actions WHERE id=action_id)
 THEN RAISE EXCEPTION 'Expected register visibility with direct SELECT closed'; END IF;
 BEGIN
   PERFORM public.p6one_hr_audit_action_owner_choices(tenant,audit,action_id,'');
   RAISE EXCEPTION 'Expected the original exact lookup to fail';
 EXCEPTION WHEN insufficient_privilege THEN
   IF sqlerrm<>'HR_AUDIT_ACTION_OWNER_SCOPE_DENIED' THEN RAISE; END IF;
 END;
END
$before$;
ROLLBACK;

\ir hr-audit-organization-action-owner-exact.sql
\ir hr-audit-organization-action-owner.test.pg.sql

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"aaa00000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
DO $closed$
DECLARE
  target uuid := 'eee00000-0000-0000-0000-000000000001';
  changed integer;
BEGIN
  IF EXISTS(SELECT FROM public.project_actions WHERE id=target) THEN RAISE EXCEPTION 'Direct SELECT widened'; END IF;
  UPDATE public.project_actions SET owner_name='Invalid' WHERE id=target;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>0 THEN RAISE EXCEPTION 'Direct UPDATE widened'; END IF;
END
$closed$;
ROLLBACK;

\ir hr-audit-organization-action-owner-exact-rollback.sql

DO $rollback$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.project_actions
   WHERE id='eee00000-0000-0000-0000-000000000001' AND owner_employee_id='fff00000-0000-0000-0000-000000000001')
 OR to_regnamespace('p6one_hr_audit_action_owner_private') IS NOT NULL
 THEN RAISE EXCEPTION 'Rollback or canonical permissions mismatch'; END IF;
END
$rollback$;
