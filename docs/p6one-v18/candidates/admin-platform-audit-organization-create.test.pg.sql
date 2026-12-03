\set ON_ERROR_STOP on
-- Reuse the real creation command and its synthetic account/organization fixture.
\ir admin-platform-organization-create.test.pg.sql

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

INSERT INTO public.canonical_audit_events VALUES (
 1,NULL,NULL,'admin.people.read','account',NULL,'allow','{}','2026-12-03 00:00:00Z'
);
INSERT INTO public.authorization_audit_logs(user_id,target_user_id,organization_id,module_key,action_key,resource_type,
 resource_id,decision,decision_source,reason,session_id,metadata)
SELECT a.user_id,a.target_user_id,a.organization_id,v.module_key,a.action_key,v.resource_type,
 a.resource_id,v.decision,v.authority,'SENTINEL_PRIVATE_REASON',a.session_id,v.metadata::jsonb
FROM public.authorization_audit_logs a
CROSS JOIN (VALUES
 ('finance','organization','allow','platform_superadmin','{"type":"company","first_role":"owner","slug":"qa-malformed"}'),
 ('administration','organization','allow','tenant_admin','{"type":"company","first_role":"owner","slug":"qa-malformed"}'),
 ('administration','organization','deny','platform_superadmin','{"type":"company","first_role":"owner","slug":"qa-malformed"}'),
 ('administration','subscription','allow','platform_superadmin','{"type":"company","first_role":"owner","slug":"qa-malformed"}'),
 ('administration','organization','allow','platform_superadmin','{"type":"company","first_role":"owner","slug":"real-company"}')
) v(module_key,resource_type,decision,authority,metadata)
WHERE a.action_key='organization_created';

SELECT id AS organization_audit_id FROM public.authorization_audit_logs
 WHERE action_key='organization_created' AND reason='Synthetic V7 acceptance' \gset
CREATE TEMP TABLE organization_audit_fixture(id uuid);
INSERT INTO organization_audit_fixture VALUES (:'organization_audit_id');
GRANT SELECT ON organization_audit_fixture TO authenticated;

CREATE FUNCTION public.assert_org_audit(expected boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_projection jsonb:=public.p6_admin_platform_audit(0);
BEGIN
 IF (v_projection->>'total')::integer IS DISTINCT FROM (CASE WHEN expected THEN 2 ELSE 1 END)
 OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_projection->'rows') r WHERE r->>'action_key'='admin.people.read')
 OR (SELECT count(*) FROM jsonb_array_elements(v_projection->'rows') r WHERE r->>'action_key'='admin.create_organization')
    IS DISTINCT FROM (CASE WHEN expected THEN 1 ELSE 0 END)
 OR (expected AND NOT EXISTS(SELECT FROM jsonb_array_elements(v_projection->'rows') r
      WHERE r->>'action_key'='admin.create_organization'
        AND r->>'id'=(SELECT id::text FROM organization_audit_fixture)
        AND r->>'target_id'='10000000-0000-4000-8000-000000000004'
        AND r->>'target_id'=r->>'organization_id'
        AND r->>'target_type'='organization'
        AND r->>'authority_source'='platform_superadmin'
        AND r->>'result'='allow'
        AND NOT (r ?| ARRAY['reason','metadata','target_user_id','session_id'])))
 THEN RAISE EXCEPTION 'organization creation audit projection mismatch'; END IF;
END
$$;
SET test.actor='10000000-0000-4000-8000-000000000001';
SET test.aal='aal2';
SET test.session='10000000-0000-4000-8000-000000000008';

\ir admin-platform-audit.sql
SET ROLE authenticated;
SELECT public.assert_org_audit(false);
RESET ROLE;
\ir admin-platform-audit-organization-create.sql
SET ROLE authenticated;
SELECT public.assert_org_audit(true);
SET test.aal='aal1';
DO $$
BEGIN
 PERFORM public.p6_admin_platform_audit(0);
 RAISE EXCEPTION 'AAL1 unexpectedly authorized';
EXCEPTION WHEN insufficient_privilege THEN
 IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
END
$$;
SET test.aal='aal2';
RESET ROLE;
\ir admin-platform-audit-organization-create-rollback.sql
SET ROLE authenticated;
SELECT public.assert_org_audit(false);
RESET ROLE;

\ir admin-platform-audit-role-licence-coverage.sql
\ir admin-platform-audit-organization-create.sql
SET ROLE authenticated;
SELECT public.assert_org_audit(true);
RESET ROLE;
\ir admin-platform-audit-organization-create-rollback.sql
SET ROLE authenticated;
SELECT public.assert_org_audit(false);
RESET ROLE;
\ir admin-platform-audit-role-licence-coverage-rollback.sql
\ir admin-platform-audit-rollback.sql

DO $$
BEGIN
 IF (SELECT count(*) FROM public.authorization_audit_logs)<>6
 OR (SELECT count(*) FROM public.organization_members)<>1
 OR (SELECT count(*) FROM public.organizations)<>1
 THEN RAISE EXCEPTION 'audit withdrawal changed operational records'; END IF;
END
$$;
\echo ADMIN_PLATFORM_AUDIT_ORGANIZATION_CREATE_PASS
