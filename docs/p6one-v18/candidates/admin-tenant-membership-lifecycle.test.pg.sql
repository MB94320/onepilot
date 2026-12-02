\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_verified_tenant_admin;
CREATE SCHEMA p6one_session_read;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,owner_user_id uuid NOT NULL);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text,
 starts_at timestamptz NOT NULL DEFAULT now()-interval '1 day',ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz,
 PRIMARY KEY (organization_id,user_id));
CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid, action_key text,target_type text,target_id uuid,result text,metadata jsonb);
CREATE VIEW public.canonical_tenant_seats AS SELECT id organization_id, current_setting('fixture.seats',true)::integer seats_available FROM public.organizations;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('fixture.actor',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $1 AND current_setting('fixture.session',true)='active' THEN auth.uid() END
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (SELECT FROM public.platform_superadmins WHERE user_id=auth.uid())
$$;
CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END
 FROM public.organization_members WHERE organization_id=$1 AND user_id=auth.uid() AND status='active'
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT public.current_organization_role($1) IN ('tenant_admin','tenant_owner')
 AND current_setting('fixture.blocked',true)='no'
 AND $2='admin' AND $3='ADMIN' AND $4='tenant' AND $5 IS NULL
$$;
CREATE FUNCTION p6one_verified_tenant_admin.founder_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN public.p6one_authorize($1,'admin','ADMIN','tenant',NULL)
   THEN public.current_organization_role($1) END
$$;
INSERT INTO public.organizations VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
SELECT '10000000-0000-4000-8000-000000000001'::uuid, ('20000000-0000-4000-8000-00000000000'||id)::uuid,role,'active'
FROM (VALUES ('1','member'), ('3','admin'), ('4','member'), ('5','admin'), ('6','external'), ('8','external')) f(id,role)
UNION ALL SELECT '10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000004','member','active';
INSERT INTO public.platform_superadmins VALUES ('20000000-0000-4000-8000-000000000006');

\ir admin-tenant-membership-lifecycle.sql
DO $$BEGIN
 IF has_function_privilege('anon','public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','EXECUTE')
    OR has_function_privilege('service_role','public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.p6_admin_command(text,uuid,text,uuid,text,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected command ACL'; END IF;
END$$;
CREATE FUNCTION public.fixture_expect(p_action text, p_target integer, p_tenant integer, p_error text, p_scope text DEFAULT 'tenant')
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 PERFORM public.p6_admin_command(p_scope,
  ('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,p_action,
  ('20000000-0000-4000-8000-00000000000'||p_target)::uuid,'Fixture');
 RAISE EXCEPTION 'expected failure %',p_error;
EXCEPTION WHEN OTHERS THEN
 IF SQLERRM<>p_error THEN RAISE; END IF;
END$$;

SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SET fixture.aal='aal1';
SET fixture.session='active';
SET fixture.blocked='no';
SET fixture.seats='1';
SELECT public.fixture_expect('suspend_membership',4,1,'MFA_REQUIRED');
SET fixture.aal='aal2';
SET fixture.session='missing';
SELECT public.fixture_expect('suspend_membership',4,1,'SESSION_REQUIRED');
SET fixture.session='active';
SET fixture.blocked='yes';
SELECT public.fixture_expect('suspend_membership',4,1,'ENTITLEMENT_DENIED');
SET fixture.blocked='no';
SELECT public.fixture_expect('suspend_membership',4,2,'ENTITLEMENT_DENIED');
SELECT public.fixture_expect('suspend_membership',4,1,'TENANT_DENIED','platform');
SELECT public.fixture_expect('suspend_membership',1,1,'ROLE_DENIED');
SELECT public.fixture_expect('suspend_membership',3,1,'ROLE_DENIED');
SELECT public.fixture_expect('suspend_membership',5,1,'ROLE_DENIED');
SELECT public.fixture_expect('suspend_membership',6,1,'ROLE_DENIED');
SELECT public.fixture_expect('change_plan',4,1,'ADMIN_CUTOVER_REQUIRED');
SELECT public.fixture_expect('suspend_membership',7,1,'NOT_FOUND');
DO $$BEGIN
 IF public.p6_admin_membership_capabilities('10000000-0000-4000-8000-000000000001')
   IS DISTINCT FROM '{"authority":"tenant_admin","actions":["suspend_membership","reactivate_membership"]}'::jsonb
 THEN RAISE EXCEPTION 'Unexpected capabilities'; END IF;
 BEGIN
   PERFORM public.p6_admin_membership_capabilities('10000000-0000-4000-8000-000000000002');
   RAISE EXCEPTION 'cross-tenant capabilities visible';
 EXCEPTION WHEN insufficient_privilege THEN
   IF SQLERRM<>'ENTITLEMENT_DENIED' THEN RAISE; END IF;
 END;
END$$;

SET fixture.actor='20000000-0000-4000-8000-000000000006';
SELECT public.fixture_expect('suspend_membership',4,1,'ROLE_DENIED');
SET fixture.actor='20000000-0000-4000-8000-000000000003';
SELECT public.p6_admin_command('tenant','10000000-0000-4000-8000-000000000001',
 'suspend_membership','20000000-0000-4000-8000-000000000004','Fixture') #>> '{result,status}' AS suspended;
SELECT public.fixture_expect('suspend_membership',4,1,'CONFLICT');
SET fixture.seats='0';
SELECT public.fixture_expect('reactivate_membership',4,1,'SEAT_LIMIT_EXCEEDED');
RESET ROLE;
DO $$BEGIN
 IF 1 <> (SELECT count(*) FROM public.organization_members WHERE status='suspended' AND suspended_at IS NOT NULL AND role='member')
    OR 1 <> (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.suspend_membership' AND metadata#>>'{previous_state,status}'='active' AND metadata#>>'{resulting_state,status}'='suspended')
 THEN RAISE EXCEPTION 'suspension/audit did not match'; END IF;
END$$;
SET ROLE authenticated;
SET fixture.seats='1';
SELECT public.p6_admin_command('tenant','10000000-0000-4000-8000-000000000001',
 'reactivate_membership','20000000-0000-4000-8000-000000000004','Fixture') #>> '{result,status}' AS reactivated;
RESET ROLE;
DO $$BEGIN
 IF EXISTS (SELECT FROM public.organization_members WHERE status<>'active' OR suspended_at IS NOT NULL)
   OR 2 <> (SELECT count(*) FROM public.canonical_audit_events)
   OR NOT EXISTS (SELECT FROM public.canonical_audit_events WHERE action_key='admin.reactivate_membership')
 THEN RAISE EXCEPTION 'reactivation/audit did not match'; END IF;
END$$;

SELECT p.proname, encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') AS definition_sha256
FROM pg_proc p WHERE p.oid IN ('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)'::regprocedure,
  'p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure,
  'p6one_admin_membership.require_authority(uuid)'::regprocedure,
  'public.p6_admin_membership_capabilities(uuid)'::regprocedure) ORDER BY 1;
SELECT 'ADMIN_MEMBERSHIP_LIFECYCLE QUALIFIED' AS proof;

SET ROLE authenticated;
SELECT public.p6_admin_command('tenant','10000000-0000-4000-8000-000000000001',
 'suspend_membership','20000000-0000-4000-8000-000000000004','Fixture rollback state') #>> '{result,status}' AS suspended;
RESET ROLE;
ALTER FUNCTION public.p6_admin_membership_capabilities(uuid) VOLATILE;
\set ON_ERROR_STOP off
\ir admin-tenant-membership-lifecycle-rollback.sql
\set ON_ERROR_STOP on
DO $$BEGIN
 IF to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NULL
 THEN RAISE EXCEPTION 'rollback over a drifted API must not execute'; END IF;
END$$;
ALTER FUNCTION public.p6_admin_membership_capabilities(uuid) STABLE;
\ir admin-tenant-membership-lifecycle-rollback.sql
DO $$BEGIN
 IF to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_membership_capabilities(uuid)') IS NOT NULL
 OR to_regnamespace('p6one_admin_membership') IS NOT NULL
 OR 3 <> (SELECT count(*) FROM public.canonical_audit_events)
 OR 1 <> (SELECT count(*) FROM public.organization_members WHERE status='suspended')
 THEN RAISE EXCEPTION 'rollback did not restore API or altered business data'; END IF;
END$$;
SELECT 'ADMIN_MEMBERSHIP_LIFECYCLE ROLLBACK QUALIFIED' AS proof;
