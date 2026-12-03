\set ON_ERROR_STOP on
\ir admin-tenant-membership-revoke.test.pg.sql
\ir admin-tenant-membership-revoke.sql
-- Fill both pages with legacy events while keeping the newly recorded revocation in the first page.
INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata,occurred_at)
SELECT '20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',
       'admin.suspend_membership','membership','20000000-0000-4000-8000-000000000004','success',
       '{"private":"omitted"}',statement_timestamp()-interval '1 day'+seq*interval '1 microsecond'
FROM generate_series(1,25) seq;
CREATE TEMP TABLE fixture_read_version_definitions AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text acl
FROM pg_proc WHERE oid IN (
 'public.p6_admin_membership_capabilities(uuid)'::regprocedure,
 'public.p6_admin_membership_history_page(uuid,uuid,timestamptz,bigint)'::regprocedure,
 'p6one_admin_membership.read_history(uuid,uuid)'::regprocedure,
 'p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)'::regprocedure
);
CREATE TEMP TABLE fixture_read_version_before AS
SELECT (SELECT count(*) FROM public.organization_members) members,(SELECT count(*) FROM public.canonical_audit_events) audit;
\ir admin-tenant-membership-read-version.sql

DO $acl$
DECLARE v_function regprocedure;
BEGIN
 FOREACH v_function IN ARRAY ARRAY[
  'public.p6_admin_membership_capabilities_v2(uuid)'::regprocedure,
  'public.p6_admin_membership_history_page_v2(uuid,uuid,timestamptz,bigint)'::regprocedure
 ] LOOP
  IF has_function_privilege('anon',v_function,'EXECUTE')
    OR has_function_privilege('service_role',v_function,'EXECUTE')
    OR NOT has_function_privilege('authenticated',v_function,'EXECUTE')
  THEN RAISE EXCEPTION 'Invalid read version ACL for %',v_function; END IF;
 END LOOP;
END
$acl$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.blocked='no';
DO $versions$
DECLARE
 v_tenant uuid:='10000000-0000-4000-8000-000000000001';
 v_target uuid:='20000000-0000-4000-8000-000000000004';
 v_before jsonb;
 v_current jsonb;
 v_rows jsonb;
 v_next jsonb;
 v_edge jsonb;
BEGIN
 v_before:=public.p6_admin_membership_capabilities(p_tenant=>v_tenant);
 v_current:=public.p6_admin_membership_capabilities_v2(p_tenant=>v_tenant);
 IF v_before->'actions' IS DISTINCT FROM '["suspend_membership","reactivate_membership","set_membership_role","set_membership_expiry"]'::jsonb
  OR v_current IS DISTINCT FROM jsonb_set(v_before,'{actions}',v_before->'actions'||'["revoke_membership"]'::jsonb)
 THEN RAISE EXCEPTION 'Capabilities do not preserve the published contract'; END IF;

 v_rows:=public.p6_admin_membership_history_page(p_tenant=>v_tenant,p_target=>v_target,p_before_at=>NULL,p_before_id=>NULL)->'rows';
 v_edge:=v_rows->19;
 v_next:=public.p6_admin_membership_history_page(v_tenant,v_target,(v_edge->>'occurred_at')::timestamptz,(v_edge->>'id')::bigint)->'rows';
 IF jsonb_array_length(v_rows)<>21
  OR v_rows->20->>'id' IS DISTINCT FROM v_next->0->>'id'
  OR EXISTS(SELECT FROM jsonb_array_elements(v_rows||v_next||(public.p6_admin_membership_history(v_tenant,v_target)->'rows')) j
            WHERE j->>'action_key'='admin.revoke_membership')
 THEN RAISE EXCEPTION 'Legacy history or pagination contract changed'; END IF;

 v_rows:=public.p6_admin_membership_history_page_v2(p_tenant=>v_tenant,p_target=>v_target,p_before_at=>NULL,p_before_id=>NULL)->'rows';
 v_edge:=v_rows->19;
 v_next:=public.p6_admin_membership_history_page_v2(v_tenant,v_target,(v_edge->>'occurred_at')::timestamptz,(v_edge->>'id')::bigint)->'rows';
 IF v_rows->20->>'id' IS DISTINCT FROM v_next->0->>'id'
  OR 1<>(SELECT count(*) FROM jsonb_array_elements(v_rows||v_next) j WHERE j->>'action_key'='admin.revoke_membership')
  OR EXISTS(SELECT FROM jsonb_array_elements(v_rows||v_next) j WHERE j?'metadata' OR j?'actor_user_id')
 THEN RAISE EXCEPTION 'Versioned history did not preserve the full paginated projection'; END IF;

 BEGIN
  PERFORM public.p6_admin_membership_history_page_v2('10000000-0000-4000-8000-000000000002',v_target,NULL,NULL);
  RAISE EXCEPTION 'Cross-tenant history was permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_admin_membership_history_page_v2(v_tenant,v_target,now(),NULL);
  RAISE EXCEPTION 'Malformed cursor was permitted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END
$versions$;
RESET ROLE;

\ir admin-tenant-membership-read-version-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6_admin_membership_history_page_v2(uuid,uuid,timestamptz,bigint)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_membership_capabilities_v2(uuid)') IS NOT NULL
 OR EXISTS(SELECT FROM fixture_read_version_definitions old JOIN pg_proc restored USING(oid)
  WHERE pg_get_functiondef(restored.oid) IS DISTINCT FROM old.definition OR restored.proacl::text IS DISTINCT FROM old.acl)
 OR (SELECT members FROM fixture_read_version_before)<>(SELECT count(*) FROM public.organization_members)
 OR (SELECT audit FROM fixture_read_version_before)<>(SELECT count(*) FROM public.canonical_audit_events)
 THEN RAISE EXCEPTION 'Read-version rollback changed revocation data or contracts'; END IF;
END
$rollback$;
SELECT 'ADMIN_MEMBERSHIP_READ_VERSION_PASS' AS proof;
