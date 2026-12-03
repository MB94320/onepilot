\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT NULLIF(current_setting('fixture.uid',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT current_setting('fixture.platform',true)='active'
$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $1 AND current_setting('fixture.session',true)='active' THEN auth.uid() END
$$;

CREATE TABLE public.canonical_audit_events(
 id bigint PRIMARY KEY, actor_user_id uuid, organization_id uuid, action_key text NOT NULL,
 target_type text NOT NULL, target_id uuid,result text NOT NULL,metadata jsonb NOT NULL,
 occurred_at timestamptz NOT NULL
);
CREATE TABLE public.authorization_audit_logs(
 id uuid PRIMARY KEY,user_id uuid,organization_id uuid,module_key text NOT NULL,action_key text NOT NULL,
 resource_type text,resource_id uuid,decision text NOT NULL,decision_source text NOT NULL,
 reason text NOT NULL,metadata jsonb NOT NULL,occurred_at timestamptz NOT NULL
);
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.canonical_audit_events TO authenticated;

INSERT INTO public.canonical_audit_events(id,action_key,target_type,result,metadata,occurred_at)
 SELECT n,'admin.suspend_membership','membership','success','{"private":"SENTINEL_TRANSACTION"}','2026-10-25 00:00:00Z'::timestamptz
 FROM generate_series(1,51) n;
INSERT INTO public.canonical_audit_events VALUES
 (9007199254740993,NULL,NULL,'admin.project_role_assignment.create','grant',NULL,'success',
  '{"authority_source":"tenant_admin","reason":"SENTINEL_CUSTOMER_REASON"}','2026-10-26 00:00:00Z'),
 (100,NULL,NULL,'finance.invoice.read','subscription',NULL,'allow','{}','2026-10-27 00:00:00Z'),
 (101,NULL,NULL,'admin.create_privacy_request','privacy_request',NULL,'success','{}','2026-10-27 00:00:00Z'),
 (102,NULL,NULL,'admin.set_membership_role','business_record',NULL,'success','{}','2026-10-27 00:00:00Z');
INSERT INTO public.authorization_audit_logs VALUES
 ('40000000-0000-4000-8000-000000000001',NULL,'10000000-0000-4000-8000-000000000001',
  'administration','subscription_assigned','platform_subscription',NULL,'allow','platform_superadmin',
  'SENTINEL_BILLING_REASON','{}','2026-10-26 01:00:00Z'),
 ('40000000-0000-4000-8000-000000000002',NULL,'10000000-0000-4000-8000-000000000001',
  'finance','subscription_assigned','platform_subscription',NULL,'allow','platform_superadmin',
  'SENTINEL_BUSINESS_REASON','{}','2026-10-27 00:00:00Z');

\ir admin-platform-audit.sql
DO $acl$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_platform_audit(integer)','EXECUTE')
    OR has_function_privilege('service_role','public.p6_admin_platform_audit(integer)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.p6_admin_platform_audit(integer)','EXECUTE')
    OR has_table_privilege('authenticated','public.authorization_audit_logs','SELECT')
    OR (SELECT prosecdef FROM pg_proc WHERE oid='public.p6_admin_platform_audit(integer)'::regprocedure)
 THEN RAISE EXCEPTION 'AUDIT_ACL_MISMATCH'; END IF;
END
$acl$;
CREATE FUNCTION public.fixture_expect_audit_denial(p_error text,p_offset integer DEFAULT 0) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM public.p6_admin_platform_audit(p_offset);
 RAISE EXCEPTION 'expected failure %',p_error;
EXCEPTION WHEN OTHERS THEN
 IF SQLERRM<>p_error THEN RAISE; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.uid='20000000-0000-4000-8000-000000000003';
SET fixture.platform='active';
SET fixture.aal='aal1';
SET fixture.session='active';
SELECT public.fixture_expect_audit_denial('MFA_REQUIRED');
SET fixture.aal='aal2';
SET fixture.platform='tenant_admin';
SELECT public.fixture_expect_audit_denial('ROLE_DENIED');
SET fixture.platform='active';
SET fixture.session='expired';
SELECT public.fixture_expect_audit_denial('SESSION_REQUIRED');
SET fixture.session='active';
SELECT public.fixture_expect_audit_denial('VALIDATION_ERROR',1);
SELECT public.fixture_expect_audit_denial('VALIDATION_ERROR',NULL);
DO $projection$
DECLARE first_page jsonb:=public.p6_admin_platform_audit(0);
        second_page jsonb:=public.p6_admin_platform_audit(50);
BEGIN
 IF (SELECT count(*) FROM public.canonical_audit_events)<>0
    OR first_page->>'scope' IS DISTINCT FROM 'platform' OR (first_page->>'total')::int<>53
    OR jsonb_array_length(first_page->'rows')<>50
    OR first_page#>>'{rows,0,action_key}' IS DISTINCT FROM 'admin.assign_subscription'
    OR first_page#>>'{rows,1,id}' IS DISTINCT FROM '9007199254740993'
    OR first_page#>>'{rows,1,authority_source}' IS DISTINCT FROM 'tenant_admin'
    OR first_page::text LIKE '%SENTINEL%' OR first_page::text LIKE '%finance.invoice.read%'
    OR jsonb_array_length(second_page->'rows')<>3
    OR EXISTS (SELECT FROM jsonb_array_elements(first_page->'rows') a
       JOIN jsonb_array_elements(second_page->'rows') b ON a->>'id'=b->>'id')
 THEN RAISE EXCEPTION 'AUDIT_PROJECTION_MISMATCH'; END IF;
 IF public.p6_admin_platform_audit(100)->'rows' IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'AUDIT_EMPTY_PAGE_MISMATCH'; END IF;
END
$projection$;
RESET ROLE;

\ir admin-platform-audit-rollback.sql
DO $rollback$
BEGIN
 IF to_regnamespace('p6one_admin_platform_audit') IS NOT NULL
    OR to_regprocedure('public.p6_admin_platform_audit(integer)') IS NOT NULL
    OR (SELECT count(*) FROM public.canonical_audit_events)<>55
    OR (SELECT count(*) FROM public.authorization_audit_logs)<>2
    OR has_table_privilege('authenticated','public.authorization_audit_logs','SELECT')
    OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.canonical_audit_events'::regclass)
 THEN RAISE EXCEPTION 'AUDIT_ROLLBACK_MISMATCH'; END IF;
END
$rollback$;
SELECT 'ADMIN_PLATFORM_AUDIT_PROJECTION_PAGINATION_AND_ROLLBACK_QUALIFIED' AS proof;
