\set ON_ERROR_STOP on
\ir admin-platform-audit-organization-designation.test.pg.sql
\ir admin-platform-organization-registry.sql
\ir admin-platform-organization-designation.sql
\ir admin-platform-audit.sql
\ir admin-platform-audit-role-licence-coverage.sql
\ir admin-platform-audit-organization-create.sql
\ir admin-platform-audit-organization-designation.sql

-- An active administrator of the exact company still has no platform audit authority.
INSERT INTO public.organization_members(organization_id,user_id,role,status)
VALUES('10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000003','admin','active');
CREATE TEMP TABLE organization_reason_baseline AS
SELECT pg_get_functiondef(oid) definition,proacl::text acl
FROM pg_proc WHERE oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure;
CREATE TEMP TABLE organization_reason_data AS
SELECT (SELECT count(*) FROM public.authorization_audit_logs) logs,
       (SELECT count(*) FROM public.canonical_audit_events) events;

\ir admin-platform-audit-organization-reason.sql
SET ROLE authenticated;
SELECT pg_catalog.set_config('test.actor','10000000-0000-4000-8000-000000000001',false);
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';
DO $reasons$
DECLARE
 v_page jsonb:=public.p6_admin_platform_audit(0);
BEGIN
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') row
     WHERE row->>'action_key'='admin.create_organization' AND row->>'reason'='Synthetic V7 acceptance'
       AND row->>'organization_id'='10000000-0000-4000-8000-000000000004'
       AND NOT (row ?| ARRAY['before_name','after_name']))
 OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') row
     WHERE row->>'action_key'='admin.rename_organization' AND row->>'reason'='Administrative QA rename'
       AND row->>'organization_id'='10000000-0000-4000-8000-000000000004'
       AND row->>'before_name'='QA Company' AND row->>'after_name'='QA Renamed')
 OR EXISTS(SELECT FROM jsonb_array_elements(v_page->'rows') row
     WHERE row ?| ARRAY['metadata','target_user_id','session_id']
        OR (row?'reason' AND row->>'action_key' NOT IN ('admin.create_organization','admin.rename_organization')))
 OR v_page::text LIKE '%SENTINEL_PRIVATE_REASON%'
 THEN RAISE EXCEPTION 'Organization audit reason projection mismatch'; END IF;
END
$reasons$;
SET test.aal='aal1';
DO $guard$
BEGIN
 PERFORM public.p6_admin_platform_audit(0);
 RAISE EXCEPTION 'AAL1 received a platform audit reason';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
END
$guard$;
SET test.aal='aal2';
SET test.actor='10000000-0000-4000-8000-000000000003';
DO $tenant_guard$
BEGIN
 PERFORM public.p6_admin_platform_audit(0);
 RAISE EXCEPTION 'AAL2 tenant administrator received a platform audit reason';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
END
$tenant_guard$;
RESET ROLE;

\ir admin-platform-audit-organization-reason-rollback.sql
DO $rollback$
BEGIN
 IF EXISTS(SELECT FROM organization_reason_baseline old JOIN pg_proc current
     ON current.oid='p6one_admin_platform_audit.read_page(integer)'::regprocedure
     WHERE pg_get_functiondef(current.oid) IS DISTINCT FROM old.definition OR current.proacl::text IS DISTINCT FROM old.acl)
 OR (SELECT logs FROM organization_reason_data)<>(SELECT count(*) FROM public.authorization_audit_logs)
 OR (SELECT events FROM organization_reason_data)<>(SELECT count(*) FROM public.canonical_audit_events)
 THEN RAISE EXCEPTION 'Organization reason rollback altered prior audit or its data'; END IF;
END
$rollback$;
SELECT 'ADMIN_PLATFORM_AUDIT_ORGANIZATION_REASON_PASS' AS proof;
