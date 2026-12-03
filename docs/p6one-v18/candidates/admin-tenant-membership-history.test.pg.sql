\set ON_ERROR_STOP on
-- Reuse the actual lifecycle command and its tested audit events.
\ir admin-tenant-membership-lifecycle.test.pg.sql
\ir admin-tenant-membership-lifecycle.sql

ALTER TABLE public.canonical_audit_events ADD COLUMN id uuid PRIMARY KEY DEFAULT gen_random_uuid();
ALTER TABLE public.canonical_audit_events ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_audit_events FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.canonical_audit_events TO authenticated;

INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
SELECT actor,tenant,action,kind,target,result,'{"reason":"exclude this audit metadata"}'::jsonb
FROM (VALUES
 ('10000000-0000-4000-8000-000000000002'::uuid,'admin.suspend_membership','membership','20000000-0000-4000-8000-000000000004'::uuid,'success'),
 ('10000000-0000-4000-8000-000000000001'::uuid,'admin.suspend_membership','membership','20000000-0000-4000-8000-000000000005'::uuid,'success'),
 ('10000000-0000-4000-8000-000000000001'::uuid,'admin.suspend_membership','membership','20000000-0000-4000-8000-000000000004'::uuid,'failure'),
 ('10000000-0000-4000-8000-000000000001'::uuid,'admin.suspend_membership','account','20000000-0000-4000-8000-000000000004'::uuid,'success'),
 ('10000000-0000-4000-8000-000000000001'::uuid,'admin.set_membership_role','membership','20000000-0000-4000-8000-000000000004'::uuid,'success')
) fixture(tenant,action,kind,target,result)
CROSS JOIN (VALUES('20000000-0000-4000-8000-000000000003'::uuid)) a(actor);

\ir admin-tenant-membership-history.sql

DO $acl$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_membership_history(uuid,uuid)','EXECUTE')
    OR has_function_privilege('service_role','public.p6_admin_membership_history(uuid,uuid)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.p6_admin_membership_history(uuid,uuid)','EXECUTE')
    OR EXISTS(SELECT FROM pg_policy WHERE polrelid='public.canonical_audit_events'::regclass)
 THEN RAISE EXCEPTION 'Unexpected permission'; END IF;
END
$acl$;

CREATE FUNCTION public.fixture_history(p_tenant int DEFAULT 1,p_target int DEFAULT 4) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER AS $read$
 SELECT public.p6_admin_membership_history(
 ('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
 ('20000000-0000-4000-8000-00000000000'||p_target)::uuid)
$read$;
CREATE FUNCTION public.fixture_history_expect(p_error text,p_tenant int DEFAULT 1,p_target int DEFAULT 4)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $check$
BEGIN
 PERFORM public.fixture_history(p_tenant,p_target);
 RAISE EXCEPTION 'Unexpected success';
EXCEPTION WHEN OTHERS THEN IF SQLERRM<>p_error THEN RAISE; END IF;
END
$check$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SET fixture.session='active';
SET fixture.blocked='no';
SELECT public.fixture_history_expect('MFA_REQUIRED');
SET fixture.aal='aal2';
SET fixture.session='missing';
SELECT public.fixture_history_expect('SESSION_REQUIRED');
SET fixture.session='active';
SET fixture.blocked='yes';
SELECT public.fixture_history_expect('ENTITLEMENT_DENIED');
SET fixture.blocked='no';
SELECT public.fixture_history_expect('ENTITLEMENT_DENIED',2,4);
SELECT public.fixture_history_expect('NOT_FOUND',1,7);
DO $visible$
DECLARE v_receipt jsonb:=public.fixture_history();
BEGIN
 IF (SELECT count(*) FROM public.canonical_audit_events)<>0
    OR v_receipt->>'organization_id'<>'10000000-0000-4000-8000-000000000001'
    OR v_receipt->>'user_id'<>'20000000-0000-4000-8000-000000000004'
    OR jsonb_array_length(v_receipt->'rows')<>3
    OR NOT EXISTS(SELECT FROM jsonb_array_elements(v_receipt->'rows') j WHERE j->>'action_key'='admin.reactivate_membership')
    OR EXISTS(SELECT FROM jsonb_array_elements(v_receipt->'rows') j WHERE j?'metadata' OR j?'actor_user_id')
    OR public.fixture_history(1,8)->'rows'<>'[]'::jsonb
 THEN RAISE EXCEPTION 'Audit projection, subject, true empty, or RLS failed'; END IF;
END
$visible$;

SET fixture.actor='20000000-0000-4000-8000-000000000006';
SELECT public.fixture_history_expect('ROLE_DENIED');
RESET ROLE;
UPDATE public.organization_members SET ends_at=now()-interval '1 hour' WHERE user_id='20000000-0000-4000-8000-000000000003';
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.fixture_history_expect('TENANT_DENIED');
RESET ROLE;
UPDATE public.organization_members SET ends_at=NULL WHERE user_id='20000000-0000-4000-8000-000000000003';

INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata)
SELECT '20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',
 'admin.suspend_membership','membership','20000000-0000-4000-8000-000000000004','success','{}'
FROM generate_series(1,25);
SET ROLE authenticated;
DO $bounded$
BEGIN
 IF jsonb_array_length(public.fixture_history()->'rows')<>21
 THEN RAISE EXCEPTION 'Reader is not bounded'; END IF;
END
$bounded$;
RESET ROLE;

CREATE TEMP TABLE lifecycle_history_before_rollback AS SELECT count(*) amount FROM public.canonical_audit_events;
\ir admin-tenant-membership-history-rollback.sql
DO $rollback$
BEGIN
 IF to_regprocedure('public.p6_admin_membership_history(uuid,uuid)') IS NOT NULL
    OR to_regprocedure('p6one_admin_membership.read_history(uuid,uuid)') IS NOT NULL
    OR to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NULL
    OR (SELECT amount FROM lifecycle_history_before_rollback)<>(SELECT count(*) FROM public.canonical_audit_events)
    OR NOT EXISTS(SELECT FROM pg_class WHERE oid='public.canonical_audit_events'::regclass AND relrowsecurity AND relforcerowsecurity)
 THEN RAISE EXCEPTION 'Reader rollback changed lifecycle authority, audit data or RLS'; END IF;
END
$rollback$;
SELECT 'ADMIN_MEMBERSHIP_HISTORY_RLS_PROJECTION_AND_ROLLBACK_QUALIFIED' AS proof;
