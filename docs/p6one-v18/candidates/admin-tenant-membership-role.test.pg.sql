\set ON_ERROR_STOP on
\ir admin-tenant-membership-lifecycle.test.pg.sql
\ir admin-tenant-membership-lifecycle.sql

CREATE TEMP TABLE fixture_original_admin_defs AS
SELECT oid,pg_get_functiondef(oid) AS definition,proacl::text AS acl
FROM pg_proc
WHERE oid IN ('p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
              'public.p6_admin_membership_capabilities(uuid)'::regprocedure);

UPDATE public.organization_members SET role='owner'
 WHERE user_id='20000000-0000-4000-8000-000000000001';
UPDATE public.organization_members SET status='active',suspended_at=NULL
 WHERE organization_id='10000000-0000-4000-8000-000000000001' AND user_id='20000000-0000-4000-8000-000000000004';

\ir admin-tenant-membership-role.sql

CREATE FUNCTION public.fixture_admin_assign(p_target integer,p_payload jsonb,p_tenant integer DEFAULT 1)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_command('tenant',('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
  'set_membership_role',('20000000-0000-4000-8000-00000000000'||p_target)::uuid,'Fixture role change',p_payload)
$$;
CREATE FUNCTION public.fixture_admin_refuse(p_target integer,p_payload jsonb,p_error text,p_tenant integer DEFAULT 1)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM public.fixture_admin_assign(p_target,p_payload,p_tenant);
 RAISE EXCEPTION 'expected failure %',p_error;
EXCEPTION WHEN OTHERS THEN
 IF SQLERRM<>p_error THEN RAISE; END IF;
END
$$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','MFA_REQUIRED');
SET fixture.aal='aal2';
SET fixture.session='missing';
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','SESSION_REQUIRED');
SET fixture.session='active';
SET fixture.blocked='yes';
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','ENTITLEMENT_DENIED');
SET fixture.blocked='no';
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','ENTITLEMENT_DENIED',2);
SELECT public.fixture_admin_refuse(4,'{"role":"owner"}','VALIDATION_ERROR');
SELECT public.fixture_admin_refuse(4,'{"role":"manager","module_keys":["finance"]}','VALIDATION_ERROR');
SELECT public.fixture_admin_refuse(4,'{"role":"admin"}','ROLE_DENIED');
SELECT public.fixture_admin_refuse(1,'{"role":"member"}','ROLE_DENIED');
SELECT public.fixture_admin_refuse(3,'{"role":"member"}','ROLE_DENIED');
SELECT public.fixture_admin_refuse(5,'{"role":"member"}','ROLE_DENIED');
SELECT public.fixture_admin_refuse(6,'{"role":"member"}','ROLE_DENIED');
SELECT public.fixture_admin_refuse(8,'{"role":"member"}','ROLE_DENIED');
DO $$BEGIN
 IF public.p6_admin_membership_capabilities('10000000-0000-4000-8000-000000000001')
   IS DISTINCT FROM '{"authority":"tenant_admin","actions":["suspend_membership","reactivate_membership","set_membership_role"]}'::jsonb
 THEN RAISE EXCEPTION 'Unexpected role capabilities'; END IF;
 IF public.fixture_admin_assign(4,'{"role":"manager"}')#>>'{result,role}' <> 'manager'
 THEN RAISE EXCEPTION 'Missing role readback'; END IF;
END$$;
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','CONFLICT');

SET fixture.actor='20000000-0000-4000-8000-000000000001';
SELECT public.fixture_admin_assign(4,'{"role":"admin"}')#>>'{result,role}' AS promoted;
SELECT public.fixture_admin_assign(4,'{"role":"member"}')#>>'{result,role}' AS demoted;
SELECT public.fixture_admin_assign(4,'{"role":"manager"}')#>>'{result,role}' AS surviving_role;
RESET ROLE;

DO $$BEGIN
 IF NOT EXISTS (
   SELECT FROM public.canonical_audit_events WHERE action_key='admin.set_membership_role'
   AND metadata#>>'{previous_state,role}'='member' AND metadata#>>'{resulting_state,role}'='manager'
 ) OR 4<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.set_membership_role')
   OR NOT EXISTS (SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000002'
          AND user_id='20000000-0000-4000-8000-000000000004' AND role='member')
 THEN RAISE EXCEPTION 'Role audit or tenant isolation failed'; END IF;
END$$;

\ir admin-tenant-membership-role-rollback.sql
DO $$BEGIN
 IF EXISTS (
   SELECT FROM fixture_original_admin_defs original JOIN pg_proc actual USING(oid)
   WHERE pg_get_functiondef(actual.oid) IS DISTINCT FROM original.definition OR actual.proacl::text IS DISTINCT FROM original.acl
 ) OR 4<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.set_membership_role')
 OR NOT EXISTS (SELECT FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
                  AND user_id='20000000-0000-4000-8000-000000000004' AND role='manager')
 THEN RAISE EXCEPTION 'Rollback did not restore API or altered business data'; END IF;
END$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.fixture_admin_refuse(4,'{"role":"manager"}','ADMIN_CUTOVER_REQUIRED');
RESET ROLE;
SELECT 'ADMIN_MEMBERSHIP_PRIMARY_ROLE AND ROLLBACK QUALIFIED' AS proof;