\set ON_ERROR_STOP on
-- Use the authenticated rename command fixture and its persisted event.
\ir admin-platform-organization-designation.test.pg.sql
\ir admin-platform-organization-registry.sql
\ir admin-platform-organization-designation.sql
ALTER TABLE public.authorization_audit_logs
 ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT statement_timestamp();
ALTER TABLE public.authorization_audit_logs FORCE ROW LEVEL SECURITY;
CREATE TABLE public.canonical_audit_events(
 id bigint PRIMARY KEY, actor_user_id uuid, organization_id uuid, action_key text NOT NULL,
 target_type text NOT NULL, target_id uuid,result text NOT NULL,metadata jsonb NOT NULL,
 occurred_at timestamptz NOT NULL
);
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
INSERT INTO public.canonical_audit_events VALUES
 (1,NULL,NULL,'admin.people.read','account',NULL,'allow','{}','2026-12-03 00:00:00Z');

-- Lookalike event in another organization and another with incorrect source.
INSERT INTO public.authorization_audit_logs(user_id,organization_id,module_key,action_key,resource_type,
 resource_id,decision,decision_source,reason,session_id,metadata)
SELECT a.user_id,v.target,'administration',a.action_key,'organization',v.target,'allow',v.authority,
 'SENTINEL_PRIVATE_REASON',a.session_id,a.metadata
FROM public.authorization_audit_logs a
CROSS JOIN (VALUES
 ('20000000-0000-4000-8000-000000000007'::uuid,'platform_superadmin'),
 ('10000000-0000-4000-8000-000000000004'::uuid,'tenant_admin')
) v(target,authority)
WHERE a.action_key='organization_designation_changed';

CREATE TEMP TABLE organization_designation_fixture(id uuid);
INSERT INTO organization_designation_fixture
 SELECT id FROM public.authorization_audit_logs WHERE action_key='organization_designation_changed'
 AND reason='Administrative QA rename';
GRANT SELECT ON organization_designation_fixture TO authenticated;

CREATE FUNCTION public.assert_org_designation_audit(expected boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_projection jsonb:=public.p6_admin_platform_audit(p_offset=>0);
BEGIN
 IF (v_projection->>'total')::integer IS DISTINCT FROM (CASE WHEN expected THEN 4 ELSE 3 END)
 OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_projection->'rows') r WHERE r->>'action_key'='admin.people.read')
 OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_projection->'rows') r WHERE r->>'action_key'='admin.create_organization')
 OR (SELECT count(*) FROM jsonb_array_elements(v_projection->'rows') r WHERE r->>'action_key'='admin.rename_organization')
    IS DISTINCT FROM (CASE WHEN expected THEN 1 ELSE 0 END)
 OR EXISTS(SELECT FROM jsonb_array_elements(v_projection->'rows') r
    WHERE r ?| ARRAY['reason','metadata','target_user_id','session_id']
       OR (r->>'action_key'<>'admin.rename_organization' AND r ?| ARRAY['before_name','after_name']))
 OR (expected AND NOT EXISTS(SELECT FROM jsonb_array_elements(v_projection->'rows') r
      WHERE r->>'action_key'='admin.rename_organization'
        AND r->>'id'=(SELECT id::text FROM organization_designation_fixture)
        AND r->>'target_id'='10000000-0000-4000-8000-000000000004'
        AND r->>'target_id'=r->>'organization_id'
        AND r->>'target_type'='organization'
        AND r->>'authority_source'='platform_superadmin'
        AND r->>'result'='allow'
        AND r->>'before_name'='QA Company'
        AND r->>'after_name'='QA Renamed'))
 THEN RAISE EXCEPTION 'organization designation audit projection mismatch'; END IF;
END
$$;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';

\ir admin-platform-audit.sql
\ir admin-platform-audit-organization-create.sql
SET ROLE authenticated;
SELECT public.assert_org_designation_audit(false);
RESET ROLE;
\ir admin-platform-audit-organization-designation.sql
SET ROLE authenticated;
SELECT public.assert_org_designation_audit(true);
SET test.aal='aal1';
DO $$
BEGIN
 PERFORM public.p6_admin_platform_audit(p_offset=>0);
 RAISE EXCEPTION 'AAL1 unexpectedly authorized';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
END
$$;
SET test.aal='aal2';
RESET ROLE;
\ir admin-platform-audit-organization-designation-rollback.sql
SET ROLE authenticated;
SELECT public.assert_org_designation_audit(false);
RESET ROLE;
\ir admin-platform-audit-organization-create-rollback.sql

\ir admin-platform-audit-role-licence-coverage.sql
\ir admin-platform-audit-organization-create.sql
\ir admin-platform-audit-organization-designation.sql
SET ROLE authenticated;
SELECT public.assert_org_designation_audit(true);
RESET ROLE;
\ir admin-platform-audit-organization-designation-rollback.sql
SET ROLE authenticated;
SELECT public.assert_org_designation_audit(false);
RESET ROLE;
\ir admin-platform-audit-organization-create-rollback.sql
\ir admin-platform-audit-role-licence-coverage-rollback.sql
\ir admin-platform-audit-rollback.sql

DO $$
BEGIN
 IF (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='organization_designation_changed')<>3
 OR (SELECT name FROM public.organizations WHERE slug='qa-example') IS DISTINCT FROM 'QA Renamed'
 THEN RAISE EXCEPTION 'audit rollback changed operational records'; END IF;
END
$$;
\ir admin-platform-organization-designation-rollback.sql
\ir admin-platform-organization-registry-rollback.sql
\echo ADMIN_PLATFORM_AUDIT_ORGANIZATION_DESIGNATION_PASS
