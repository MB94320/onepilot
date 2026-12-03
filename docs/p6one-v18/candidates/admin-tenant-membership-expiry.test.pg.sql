\set ON_ERROR_STOP on
\ir admin-membership-external-role.test.pg.sql
\ir admin-membership-external-role.sql
\ir admin-tenant-membership-history.sql
\ir admin-tenant-membership-history-page.sql

-- Model the existing canonical membership-time boundary on the fixture's simplified role resolver.
CREATE OR REPLACE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END
 FROM public.organization_members WHERE organization_id=$1 AND user_id=auth.uid() AND status='active'
 AND starts_at<=statement_timestamp() AND (ends_at IS NULL OR ends_at>statement_timestamp())
 AND suspended_at IS NULL AND revoked_at IS NULL
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT SELECT ON public.organization_members TO authenticated;
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 VALUES('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000009','member','active');

CREATE TEMP TABLE fixture_expiry_baseline AS SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text AS acl
FROM pg_proc WHERE oid IN (
 'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
 'public.p6_admin_membership_capabilities(uuid)'::regprocedure,
 'p6one_admin_membership.read_history(uuid,uuid)'::regprocedure,
 'p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)'::regprocedure
);
\ir admin-tenant-membership-expiry.sql

CREATE FUNCTION public.fixture_membership_expiry(p_target integer,p_payload jsonb,p_tenant integer DEFAULT 1)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_command(p_scope=>'tenant',p_tenant=>('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
  p_action=>'set_membership_expiry',p_target=>('20000000-0000-4000-8000-00000000000'||p_target)::uuid,
  p_reason=>'Fixture tenant expiry',p_payload=>p_payload)
$$;
CREATE FUNCTION public.fixture_expiry_refuse(p_target integer,p_payload jsonb,p_expected text,p_tenant integer DEFAULT 1)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM public.fixture_membership_expiry(p_target,p_payload,p_tenant);
 RAISE EXCEPTION 'expected failure %',p_expected;
EXCEPTION WHEN OTHERS THEN IF SQLERRM<>p_expected THEN RAISE; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SET fixture.blocked='no';
SET fixture.session='active';
SELECT public.fixture_expiry_refuse(4,jsonb_build_object('ends_at',to_char(clock_timestamp() AT TIME ZONE 'UTC'+interval '1 day','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),'MFA_REQUIRED');
SET fixture.aal='aal2';
DO $$
DECLARE
 v_tenant uuid:='10000000-0000-4000-8000-000000000001';
 v_target uuid:='20000000-0000-4000-8000-000000000004';
 v_first timestamptz:=clock_timestamp()+interval '1 day';
 v_extension timestamptz:=v_first+interval '1 day';
 v_first_arg jsonb:=jsonb_build_object('ends_at',to_char(v_first AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
 v_extension_arg jsonb:=jsonb_build_object('ends_at',to_char(v_extension AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'));
 v_receipt jsonb;
BEGIN
 IF NOT (public.p6_admin_membership_capabilities(v_tenant)->'actions' ? 'set_membership_expiry')
 THEN RAISE EXCEPTION 'Missing expiry capability'; END IF;
 PERFORM public.fixture_expiry_refuse(1,v_first_arg,'ROLE_DENIED');
 PERFORM public.fixture_expiry_refuse(5,v_first_arg,'ROLE_DENIED');
 PERFORM public.fixture_expiry_refuse(6,v_first_arg,'ROLE_DENIED');
 PERFORM public.fixture_expiry_refuse(8,v_first_arg,'ROLE_DENIED');
 PERFORM public.fixture_expiry_refuse(4,v_first_arg,'ENTITLEMENT_DENIED',2);
 PERFORM public.fixture_expiry_refuse(4,'{"ends_at":"2026-02-31T12:00:00Z"}','VALIDATION_ERROR');
 PERFORM public.fixture_expiry_refuse(4,'{"ends_at":"infinity"}','VALIDATION_ERROR');
 PERFORM public.fixture_expiry_refuse(4,v_first_arg||'{"status":"active"}'::jsonb,'VALIDATION_ERROR');
 v_receipt:=public.fixture_membership_expiry(4,v_first_arg);
 IF (v_receipt#>>'{result,ends_at}')::timestamptz IS DISTINCT FROM v_first
    OR v_receipt#>>'{result,status}' IS DISTINCT FROM 'active'
 THEN RAISE EXCEPTION 'First expiry not confirmed'; END IF;
 v_receipt:=public.fixture_membership_expiry(4,v_extension_arg);
 IF (v_receipt#>>'{result,ends_at}')::timestamptz IS DISTINCT FROM v_extension
 THEN RAISE EXCEPTION 'Extended expiry not confirmed'; END IF;
 PERFORM public.fixture_expiry_refuse(4,v_first_arg,'CONFLICT');
 IF (SELECT count(*) FROM jsonb_array_elements(public.p6_admin_membership_history_page(
   p_tenant=>v_tenant,p_target=>v_target,p_before_at=>NULL,p_before_id=>NULL)->'rows')
   WHERE value->>'action_key'='admin.set_membership_expiry')<>2
 OR (SELECT count(*) FROM jsonb_array_elements(public.p6_admin_membership_history(v_tenant,v_target)->'rows')
   WHERE value->>'action_key'='admin.set_membership_expiry')<>2
 THEN RAISE EXCEPTION 'Expiry audit not visible in paginated and fallback readers'; END IF;
END
$$;
SELECT public.fixture_membership_expiry(9,jsonb_build_object('ends_at',
 to_char(clock_timestamp() AT TIME ZONE 'UTC'+interval '1 second','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')));
SELECT pg_sleep(1.1);
SET fixture.actor='20000000-0000-4000-8000-000000000009';
DO $$
BEGIN
 IF public.current_organization_role('10000000-0000-4000-8000-000000000001') IS NOT NULL
 THEN RAISE EXCEPTION 'Scheduled expiry did not terminate active membership in the fixture resolver'; END IF;
END
$$;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.fixture_expiry_refuse(9,jsonb_build_object('ends_at',
 to_char(clock_timestamp() AT TIME ZONE 'UTC'+interval '1 day','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),'CONFLICT');
RESET ROLE;

\ir admin-tenant-membership-expiry-rollback.sql
DO $$
BEGIN
 IF EXISTS (
   SELECT FROM fixture_expiry_baseline original JOIN pg_proc actual USING(oid)
   WHERE pg_get_functiondef(actual.oid) IS DISTINCT FROM original.definition OR actual.proacl::text IS DISTINCT FROM original.acl
 ) OR 3<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.set_membership_expiry')
 OR NOT EXISTS(SELECT FROM public.organization_members WHERE user_id='20000000-0000-4000-8000-000000000004'
   AND organization_id='10000000-0000-4000-8000-000000000001' AND ends_at IS NOT NULL AND status='active')
 OR EXISTS(SELECT FROM public.organization_members WHERE user_id='20000000-0000-4000-8000-000000000004'
   AND organization_id='10000000-0000-4000-8000-000000000002' AND ends_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Expiry rollback or tenant isolation mismatch'; END IF;
END
$$;
SELECT 'ADMIN_MEMBERSHIP_EXPIRY_PASS' AS proof;
