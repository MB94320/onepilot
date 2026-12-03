-- Run after commands in the reviewed ADM-07 and manual licence lifecycle fixture.
-- Complete only the fixture columns/ACL that the read projection requires.
ALTER TABLE public.canonical_audit_events ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.authorization_audit_logs
 ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.authorization_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs FORCE ROW LEVEL SECURITY;

\ir admin-platform-audit.sql
CREATE TEMP TABLE fixture_role_licence_audit_expected AS
 SELECT id::text AS id,organization_id,target_id,action_key
 FROM public.canonical_audit_events
 WHERE target_type='role_assignment' AND action_key LIKE 'admin.project_role_assignment.%'
 UNION ALL
 SELECT id::text,organization_id,resource_id,
   CASE action_key
    WHEN 'subscription_manual_extend' THEN 'admin.extend_manual_subscription'
    WHEN 'subscription_manual_suspend' THEN 'admin.suspend_manual_subscription'
    WHEN 'subscription_manual_reactivate' THEN 'admin.reactivate_manual_subscription'
    WHEN 'subscription_manual_revoke' THEN 'admin.revoke_manual_subscription'
   END
 FROM public.authorization_audit_logs
 WHERE module_key='administration' AND resource_type='platform_subscription'
   AND action_key LIKE 'subscription_manual_%';
SELECT public.assert_case((SELECT count(*) FROM fixture_role_licence_audit_expected)=12,
 'eight real role records and four real licence transitions exist in the fixture');
SELECT public.assert_case((SELECT count(DISTINCT action_key) FROM fixture_role_licence_audit_expected)=9,
 'the five role commands and four licence transitions all ran in the fixture');
CREATE TEMP TABLE fixture_role_licence_audit_baseline(data jsonb);
GRANT SELECT ON fixture_role_licence_audit_expected TO authenticated;
GRANT SELECT,INSERT ON fixture_role_licence_audit_baseline TO authenticated;

SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SET fixture.aal='aal2';
INSERT INTO fixture_role_licence_audit_baseline SELECT public.p6_admin_platform_audit(0);
SELECT public.assert_case(NOT EXISTS(
 SELECT FROM fixture_role_licence_audit_expected e
 JOIN jsonb_array_elements((SELECT data->'rows' FROM fixture_role_licence_audit_baseline)) AS r ON r->>'id'=e.id
 ), 'baseline projection misses the real target types and actions');
RESET ROLE;

\ir admin-platform-audit-role-licence-coverage.sql
BEGIN;
INSERT INTO public.canonical_audit_events(organization_id,action_key,target_type,target_id,result,metadata)
 VALUES
  ('d3600000-0000-4000-8001-000000000000','admin.project_role_assignment.create','grant','40000000-0000-4000-8000-000000000021','success','{}'),
  ('d3600000-0000-4000-8001-000000000000','admin.project_role_assignment.export','role_assignment','40000000-0000-4000-8000-000000000022','success','{}'),
  ('d3600000-0000-4000-8001-000000000000','finance.invoice.read','role_assignment','40000000-0000-4000-8000-000000000023','allow','{}');
INSERT INTO public.authorization_audit_logs(organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,metadata)
 VALUES
  ('d3600000-0000-4000-8001-000000000000','finance','subscription_manual_suspend','platform_subscription','40000000-0000-4000-8000-000000000024','allow','platform_superadmin','Fixture wrong module','{}'),
  ('d3600000-0000-4000-8001-000000000000','administration','subscription_manual_extend','platform_subscription','40000000-0000-4000-8000-000000000025','allow','membership_role','Fixture wrong authority','{}'),
  ('d3600000-0000-4000-8001-000000000000','administration','subscription_manual_revoke','platform_invoice','40000000-0000-4000-8000-000000000026','allow','platform_superadmin','Fixture wrong resource','{}');
SET LOCAL ROLE authenticated;
SELECT public.assert_case((SELECT count(*) FROM fixture_role_licence_audit_expected e
 JOIN jsonb_array_elements(public.p6_admin_platform_audit(0)->'rows') AS r
  ON r->>'id'=e.id AND (r->>'organization_id')::uuid=e.organization_id
   AND (r->>'target_id')::uuid=e.target_id AND r->>'action_key'=e.action_key)=12,
 'projection faithfully returns the twelve real IDs with their action and target');
SELECT public.assert_case(NOT EXISTS(SELECT FROM jsonb_array_elements(public.p6_admin_platform_audit(0)->'rows') AS r
 WHERE r ?| ARRAY['metadata','reason','session_id','previous_subscription_id']
 OR r->>'target_id' ~ '^40000000-0000-4000-8000-00000000002[1-6]$'),
 'projection excludes unrelated sources and private payloads');
SELECT public.assert_case((public.p6_admin_platform_audit(0)->>'total')::integer=
 (SELECT (data->>'total')::integer+12 FROM fixture_role_licence_audit_baseline),
 'only the twelve new rows are added to the platform audit count');
SET LOCAL fixture.aal='aal1';
SELECT public.assert_throws('SELECT public.p6_admin_platform_audit(0)','42501');
SET LOCAL fixture.aal='aal2';
SET LOCAL fixture.uid='20000000-0000-4000-8000-000000000057';
SET LOCAL fixture.session='30000000-0000-4000-8000-000000000057';
SELECT public.assert_throws('SELECT public.p6_admin_platform_audit(0)','42501');
ROLLBACK;

SELECT public.assert_case(has_function_privilege('authenticated','public.p6_admin_platform_audit(integer)','EXECUTE')
 AND NOT has_function_privilege('anon','public.p6_admin_platform_audit(integer)','EXECUTE')
 AND NOT has_function_privilege('service_role','public.p6_admin_platform_audit(integer)','EXECUTE'),
 'coverage preserves the original granted roles');

\ir admin-platform-audit-role-licence-coverage-rollback.sql
SET ROLE authenticated;
SET fixture.uid = '20000000-0000-4000-8000-000000000001';
SET fixture.session = '30000000-0000-4000-8000-000000000001';
SELECT public.assert_case(public.p6_admin_platform_audit(0)=(SELECT data FROM fixture_role_licence_audit_baseline),
 'coverage rollback returns the exact baseline projection');
RESET ROLE;
SELECT public.assert_case((SELECT count(*) FROM public.canonical_audit_events
 WHERE action_key LIKE 'admin.project_role_assignment.%')=8
 AND (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key LIKE 'subscription_manual_%')=4,
 'coverage rollback preserves all audited changes');
\echo ADMIN_PLATFORM_AUDIT_ROLE_LICENCE_COVERAGE_PASS
\ir admin-platform-audit-rollback.sql
