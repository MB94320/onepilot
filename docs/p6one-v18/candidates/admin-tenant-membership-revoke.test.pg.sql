\set ON_ERROR_STOP on
\ir admin-tenant-membership-expiry.test.pg.sql
\ir admin-tenant-membership-expiry.sql

-- A suspended target with a recorded suspension instant, and another target for audit failure.
INSERT INTO public.organization_members(organization_id,user_id,role,status,suspended_at) VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000010','member','suspended',statement_timestamp()),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000011','member','active',NULL);
-- Synthetic reproduction of the three historical DEMO rows, without using real IDs or timestamps.
INSERT INTO public.organization_members(organization_id,user_id,role,status,revoked_at)
SELECT '10000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(recipient::text,12,'0'))::uuid,
       'member','active',statement_timestamp()-interval '12 hours'
FROM generate_series(12,14) recipient;
CREATE TEMP TABLE fixture_revoke_historical AS SELECT * FROM public.organization_members WHERE revoked_at IS NOT NULL;
ALTER TABLE public.organization_members ADD CONSTRAINT fixture_membership_status
 CHECK(status IN ('active','suspended','revoked'));
ALTER TABLE public.canonical_audit_events ADD CONSTRAINT fixture_audit_accepts_reason
 CHECK(metadata->>'reason' IS DISTINCT FROM 'Force audit failure');

-- Mirror the canonical predicates for ordinary tenant members and exercise historical RLS consumers.
CREATE OR REPLACE FUNCTION public.current_organization_role(uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' WHEN 'user' THEN 'member' ELSE role END
 FROM public.organization_members WHERE organization_id=$1 AND user_id=auth.uid()
 AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL
 AND starts_at<=statement_timestamp() AND (ends_at IS NULL OR ends_at>statement_timestamp())
$$;
CREATE FUNCTION public.is_organization_member(target_organization_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET row_security=off AS $$
 SELECT target_organization_id IS NOT NULL AND public.current_organization_role(target_organization_id) IS NOT NULL
$$;
CREATE TABLE public.fixture_membership_scoped(organization_id uuid NOT NULL);
INSERT INTO public.fixture_membership_scoped SELECT id FROM public.organizations;
ALTER TABLE public.fixture_membership_scoped ENABLE ROW LEVEL SECURITY;
CREATE POLICY legacy_members ON public.fixture_membership_scoped FOR SELECT TO authenticated
 USING (public.is_organization_member(organization_id));
GRANT SELECT ON public.fixture_membership_scoped TO authenticated;

CREATE TEMP TABLE fixture_revoke_baseline AS SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text AS acl
FROM pg_proc WHERE oid IN (
 'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
 'public.p6_admin_membership_capabilities(uuid)'::regprocedure,
 'p6one_admin_membership.read_history(uuid,uuid)'::regprocedure,
 'p6one_admin_membership.read_history_page(uuid,uuid,timestamptz,bigint)'::regprocedure
);
\ir admin-tenant-membership-revoke.sql

DO $$
BEGIN
 IF EXISTS (
   SELECT FROM fixture_revoke_historical baseline
   LEFT JOIN public.organization_members member USING (organization_id,user_id)
   WHERE member IS NULL OR to_jsonb(member) IS DISTINCT FROM to_jsonb(baseline)
 ) OR has_function_privilege('authenticated','p6one_admin_membership.reject_revoked_transition()','EXECUTE')
   OR has_function_privilege('anon','p6one_admin_membership.reject_revoked_transition()','EXECUTE')
   OR has_function_privilege('service_role','p6one_admin_membership.reject_revoked_transition()','EXECUTE')
 THEN RAISE EXCEPTION 'Historical memberships or trigger ACL changed unexpectedly'; END IF;
END
$$;

CREATE FUNCTION public.fixture_membership_revoke(p_target integer,p_reason text DEFAULT 'Synthetic access revocation',p_tenant integer DEFAULT 1)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_command(
  p_scope=>'tenant',p_tenant=>('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
  p_action=>'revoke_membership',p_target=>('20000000-0000-4000-8000-'||lpad(p_target::text,12,'0'))::uuid,
  p_reason=>p_reason,p_payload=>'{}'::jsonb)
$$;
CREATE FUNCTION public.fixture_revoke_refuse(p_target integer,p_expected text,p_tenant integer DEFAULT 1)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM public.fixture_membership_revoke(p_target,p_tenant=>p_tenant);
 RAISE EXCEPTION 'expected failure %',p_expected;
EXCEPTION WHEN OTHERS THEN IF SQLERRM<>p_expected THEN RAISE; END IF;
END
$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SET fixture.blocked='no';
SET fixture.session='active';
SELECT public.fixture_revoke_refuse(4,'MFA_REQUIRED');
SET fixture.aal='aal2';
SET fixture.session='missing';
SELECT public.fixture_revoke_refuse(4,'SESSION_REQUIRED');
SET fixture.session='active';
SELECT public.fixture_revoke_refuse(1,'ROLE_DENIED');
SELECT public.fixture_revoke_refuse(3,'ROLE_DENIED');
SELECT public.fixture_revoke_refuse(5,'ROLE_DENIED');
SELECT public.fixture_revoke_refuse(6,'ROLE_DENIED');
SELECT public.fixture_revoke_refuse(8,'ROLE_DENIED');
SELECT public.fixture_revoke_refuse(4,'ENTITLEMENT_DENIED',2);
DO $$
DECLARE
 v_tenant uuid:='10000000-0000-4000-8000-000000000001';
 v_target uuid:='20000000-0000-4000-8000-000000000004';
 v_receipt jsonb;
BEGIN
 IF NOT (public.p6_admin_membership_capabilities(v_tenant)->'actions' ? 'revoke_membership')
 THEN RAISE EXCEPTION 'Missing revocation capability'; END IF;
 v_receipt:=public.fixture_membership_revoke(4);
 IF v_receipt#>>'{result,status}' IS DISTINCT FROM 'revoked' OR v_receipt#>>'{result,revoked_at}' IS NULL
 OR v_receipt#>>'{result,organization_id}' IS DISTINCT FROM v_tenant::text
 OR v_receipt#>>'{result,user_id}' IS DISTINCT FROM v_target::text
 THEN RAISE EXCEPTION 'Active membership revocation not confirmed'; END IF;
 PERFORM public.fixture_revoke_refuse(4,'CONFLICT');
 IF (public.fixture_membership_revoke(9))#>>'{result,status}' IS DISTINCT FROM 'revoked'
 OR (public.fixture_membership_revoke(10))#>>'{result,status}' IS DISTINCT FROM 'revoked'
 THEN RAISE EXCEPTION 'Expired or suspended membership revocation not confirmed'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(public.p6_admin_membership_history_page(
  p_tenant=>v_tenant,p_target=>v_target,p_before_at=>NULL,p_before_id=>NULL)->'rows')
  WHERE value->>'action_key'='admin.revoke_membership')<>1
 OR (SELECT count(*) FROM jsonb_array_elements(public.p6_admin_membership_history(v_tenant,v_target)->'rows')
  WHERE value->>'action_key'='admin.revoke_membership')<>1
 THEN RAISE EXCEPTION 'Revoked membership history not retained'; END IF;
 BEGIN
  PERFORM public.fixture_membership_revoke(11,'Force audit failure');
  RAISE EXCEPTION 'Revocation survived failed audit';
 EXCEPTION WHEN check_violation THEN IF SQLERRM NOT LIKE '%fixture_audit_accepts_reason%' THEN RAISE; END IF;
 END;
 PERFORM public.fixture_expect('reactivate_membership',4,1,'CONFLICT');
 PERFORM public.fixture_revoke_refuse(12,'CONFLICT');
 BEGIN
  PERFORM public.p6_admin_command('tenant',v_tenant,'reactivate_membership',
   '20000000-0000-4000-8000-000000000012','Historical fixture');
  RAISE EXCEPTION 'Historical membership was reactivated';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF;
 END;
END
$$;
SET fixture.actor='20000000-0000-4000-8000-000000000004';
DO $$
BEGIN
 IF public.current_organization_role('10000000-0000-4000-8000-000000000001') IS NOT NULL
 OR public.current_organization_role('10000000-0000-4000-8000-000000000002') IS DISTINCT FROM 'member'
 OR public.is_organization_member('10000000-0000-4000-8000-000000000001')
 OR (SELECT array_agg(organization_id::text ORDER BY organization_id) FROM public.fixture_membership_scoped)
    IS DISTINCT FROM ARRAY['10000000-0000-4000-8000-000000000002']
 THEN RAISE EXCEPTION 'Revocation did not isolate the selected tenant on the canonical and legacy paths'; END IF;
END
$$;
SET fixture.actor='20000000-0000-4000-8000-000000000012';
DO $$
BEGIN
 IF public.is_organization_member('10000000-0000-4000-8000-000000000001')
 OR EXISTS(SELECT FROM public.fixture_membership_scoped)
 THEN RAISE EXCEPTION 'Historical membership acquired tenant access'; END IF;
END
$$;
RESET ROLE;

-- The status transitions used by the legacy operator remain blocked.
DO $$
DECLARE
 v_now timestamptz:=statement_timestamp();
 v_tenant uuid:='10000000-0000-4000-8000-000000000001';
 v_revoked uuid:='20000000-0000-4000-8000-000000000004';
 v_historical uuid:='20000000-0000-4000-8000-000000000012';
 v_status text;
 v_user uuid;
BEGIN
 FOREACH v_user IN ARRAY ARRAY[v_revoked,v_historical] LOOP
  FOREACH v_status IN ARRAY ARRAY['active','suspended'] LOOP
   BEGIN
    UPDATE public.organization_members SET status=v_status
    WHERE organization_id=v_tenant AND user_id=v_user;
    IF v_user<>v_historical OR v_status<>'active'
    THEN RAISE EXCEPTION 'Legacy transition survived terminal revocation: %',v_status; END IF;
   EXCEPTION WHEN check_violation THEN
    IF SQLERRM<>'ADM_MEMBERSHIP_REVOCATION_TERMINAL' OR (v_user=v_historical AND v_status='active')
    THEN RAISE; END IF;
   END;
  END LOOP;
  BEGIN
   UPDATE public.organization_members SET revoked_at=NULL
   WHERE organization_id=v_tenant AND user_id=v_user;
   RAISE EXCEPTION 'Revocation date was cleared';
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM<>'ADM_MEMBERSHIP_REVOCATION_TERMINAL' THEN RAISE; END IF;
  END;
 END LOOP;
 UPDATE public.organization_members SET ends_at=v_now+interval '1 day'
 WHERE organization_id=v_tenant AND user_id=v_historical;
 IF NOT EXISTS(SELECT FROM public.organization_members member JOIN fixture_revoke_historical baseline
   USING(organization_id,user_id) WHERE member.user_id=v_historical AND member.ends_at=v_now+interval '1 day'
   AND member.revoked_at=baseline.revoked_at AND member.status=baseline.status AND member.role=baseline.role)
 THEN RAISE EXCEPTION 'Historical bookkeeping update was blocked or changed revocation'; END IF;
END
$$;
\ir admin-tenant-membership-revoke-rollback.sql
DO $$
BEGIN
 IF EXISTS (
   SELECT FROM fixture_revoke_baseline original JOIN pg_proc actual USING(oid)
   WHERE pg_get_functiondef(actual.oid) IS DISTINCT FROM original.definition OR actual.proacl::text IS DISTINCT FROM original.acl
 ) OR EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.organization_members'::regclass
              AND tgname='organization_members_revocation_terminal')
 OR to_regprocedure('p6one_admin_membership.reject_revoked_transition()') IS NOT NULL
 OR 3<>(SELECT count(*) FROM public.organization_members member
         JOIN fixture_revoke_historical baseline USING(organization_id,user_id)
         WHERE member.status='active' AND member.revoked_at=baseline.revoked_at AND member.role='member')
 OR 3<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.revoke_membership')
 OR NOT EXISTS(SELECT FROM public.canonical_audit_events WHERE action_key='admin.revoke_membership'
   AND target_id='20000000-0000-4000-8000-000000000010' AND metadata#>>'{previous_state,suspended_at}' IS NOT NULL)
 OR 3<>(SELECT count(*) FROM public.organization_members
   WHERE organization_id='10000000-0000-4000-8000-000000000001' AND status='revoked' AND revoked_at IS NOT NULL)
 OR NOT EXISTS(SELECT FROM public.organization_members WHERE user_id='20000000-0000-4000-8000-000000000011'
   AND status='active' AND revoked_at IS NULL)
 THEN RAISE EXCEPTION 'Revocation rollback or retained membership provenance mismatch'; END IF;
END
$$;
SELECT 'ADMIN_MEMBERSHIP_REVOKE_PASS' AS proof;
