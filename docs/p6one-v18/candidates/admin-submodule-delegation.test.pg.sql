\set ON_ERROR_STOP on
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_commercial;
CREATE SCHEMA p6one_session_read;
CREATE SCHEMA p6one_verified_tenant_admin;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('app.actor',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('app.aal',true))$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN $1 AND current_setting('app.session',true)='active' THEN auth.uid() END
$$;
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION p6one_commercial.feature_entitled(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $1='10000000-0000-4000-8000-000000000001'::uuid AND $2='module.admin'
$$;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,owner_user_id uuid);
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text,status text,
 starts_at timestamptz NOT NULL DEFAULT now()-interval '1 day',ends_at timestamptz,suspended_at timestamptz,revoked_at timestamptz,
 PRIMARY KEY (organization_id,user_id));
CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY);
CREATE TABLE public.canonical_scope_registry(scope_key text PRIMARY KEY,fr_label text,resource_bound boolean);
CREATE TABLE public.canonical_module_registry(module_key text PRIMARY KEY,active boolean);
CREATE TABLE public.canonical_permission_registry(permission_key text PRIMARY KEY);
CREATE TABLE public.canonical_access_grants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid,user_id uuid,module_key text,
  permission_key text,scope_key text REFERENCES public.canonical_scope_registry,scope_id uuid,effect text,
  starts_at timestamptz NOT NULL DEFAULT now()-interval '1 minute',ends_at timestamptz,revoked_at timestamptz,created_by uuid,reason text);
CREATE TABLE public.canonical_audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb,occurred_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.canonical_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
CREATE VIEW public.canonical_tenant_seats AS SELECT id as organization_id,1 AS seats_available FROM public.organizations;
CREATE FUNCTION public.current_organization_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE role WHEN 'owner' THEN 'tenant_owner' WHEN 'admin' THEN 'tenant_admin' ELSE role END
 FROM public.organization_members WHERE organization_id=$1 AND user_id=auth.uid() AND status='active'
$$;
CREATE FUNCTION public.p6one_authorize(uuid,text,text,text,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT $2='admin' AND $3='ADMIN' AND $4='tenant' AND $5 IS NULL
 AND public.current_organization_role($1) IN ('tenant_owner','tenant_admin')
$$;
CREATE FUNCTION p6one_verified_tenant_admin.founder_role(uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT NULL::text$$;
INSERT INTO public.canonical_scope_registry VALUES ('tenant','Organisation',false),('project','Projet',true);
INSERT INTO public.canonical_module_registry VALUES ('admin',true);
INSERT INTO public.canonical_permission_registry VALUES ('READ'),('ADMIN');
INSERT INTO public.organizations VALUES
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003');
INSERT INTO public.organization_members(organization_id,user_id,role,status)
SELECT '10000000-0000-4000-8000-000000000001'::uuid,('20000000-0000-4000-8000-00000000000'||id)::uuid,role,'active'
FROM (VALUES ('1','owner'),('2','member'),('4','admin')) AS targets(id,role)
UNION ALL SELECT '10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','owner','active';
INSERT INTO public.canonical_audit_events(organization_id,action_key,result,metadata) VALUES
 ('10000000-0000-4000-8000-000000000001','admin.suspend_membership','success','{"private":42}'),
 ('10000000-0000-4000-8000-000000000002','admin.reactivate_membership','success','{}'),
 ('10000000-0000-4000-8000-000000000001','admin.sessions.read','success','{}');
\ir admin-tenant-membership-lifecycle.sql
\ir admin-audit-delegated.sql
\ir admin-submodule-delegation.sql

CREATE FUNCTION public.assert_delegation_denied(p_query text,p_message text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 EXECUTE p_query;
 RAISE EXCEPTION 'expected failure %',p_message;
EXCEPTION WHEN OTHERS THEN
 IF SQLERRM<>p_message THEN RAISE; END IF;
END$$;
DO $$BEGIN
 IF has_function_privilege('anon','public.p6_admin_delegated_audit(uuid,integer)','EXECUTE') OR
    has_function_privilege('service_role','public.p6_admin_audit_delegation(uuid,text,uuid,text,timestamp with time zone)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected delegation ACL'; END IF;
END$$;
SET ROLE authenticated;
SET app.actor='20000000-0000-4000-8000-000000000001';
SET app.aal='aal2';

SET app.session='active';
DO $$BEGIN
 IF public.p6_admin_audit_delegation_capability('10000000-0000-4000-8000-000000000001')->>'can_manage' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'authority must see management capability'; END IF;
END$$;

SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_audit_delegation('10000000-0000-4000-8000-000000000001','create','20000000-0000-4000-8000-000000000004','Fixture audit role')$$,'TENANT_DENIED');
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_audit_delegation('10000000-0000-4000-8000-000000000001','create','20000000-0000-4000-8000-000000000003','Fixture audit role')$$,'TENANT_DENIED');
SELECT public.p6_admin_audit_delegation('10000000-0000-4000-8000-000000000001','create',
 '20000000-0000-4000-8000-000000000002','Fixture audit role',now()+interval '1 day')->>'id' AS grant_id \gset

DO $$DECLARE result jsonb;
BEGIN
 result:=public.p6_admin_audit_delegation_management('10000000-0000-4000-8000-000000000001',
   ARRAY['20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003']::uuid[]);
 IF jsonb_array_length(result->'rows')<>1 OR result->'rows'->0->>'user_id'<>'20000000-0000-4000-8000-000000000002'
 THEN RAISE EXCEPTION 'management lookup did not filter exact tenant and recipients'; END IF;
END$$;
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_audit_delegation('10000000-0000-4000-8000-000000000001','create','20000000-0000-4000-8000-000000000002','Fixture audit role')$$,'CONFLICT');


SET app.actor='20000000-0000-4000-8000-000000000002';
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_audit_delegation_management('10000000-0000-4000-8000-000000000001',
   ARRAY['20000000-0000-4000-8000-000000000002']::uuid[])$$,'ENTITLEMENT_DENIED');
SET app.aal='aal1';
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_delegated_audit('10000000-0000-4000-8000-000000000001')$$,'MFA_REQUIRED');
SET app.aal='aal2';
SET app.session='missing';
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_delegated_audit('10000000-0000-4000-8000-000000000001')$$,'SESSION_REQUIRED');
SET app.session='active';
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_delegated_audit('10000000-0000-4000-8000-000000000002')$$,'TENANT_DENIED');
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_audit_delegation('10000000-0000-4000-8000-000000000001','create','20000000-0000-4000-8000-000000000002','Fixture audit role')$$,'ENTITLEMENT_DENIED');
DO $$DECLARE result jsonb;
BEGIN

 IF public.p6_admin_audit_delegation_capability('10000000-0000-4000-8000-000000000001')
  IS DISTINCT FROM '{"can_read":true,"can_manage":false,"organization_id":"10000000-0000-4000-8000-000000000001"}'::jsonb
 THEN RAISE EXCEPTION 'delegate must see read-only capability'; END IF;
 result:=public.p6_admin_delegated_audit('10000000-0000-4000-8000-000000000001');
 IF result->>'total' <> '1' OR result->'rows'->0->>'action_key' <> 'admin.suspend_membership'
 OR result::text LIKE '%private%' OR result::text LIKE '%actor_user_id%'
 THEN RAISE EXCEPTION 'unexpected delegated audit scope'; END IF;
END$$;

RESET ROLE;
INSERT INTO public.canonical_access_grants(organization_id,user_id,module_key,permission_key,scope_key,effect)
 VALUES ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','admin','READ','tenant','deny');
SET ROLE authenticated;
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_delegated_audit('10000000-0000-4000-8000-000000000001')$$,'GRANT_DENIED');
SET app.actor='20000000-0000-4000-8000-000000000001';
SELECT public.p6_admin_audit_delegation('10000000-0000-4000-8000-000000000001','revoke',:'grant_id','Fixture revoke audit')->>'revoked_at' AS revoked_at \gset
SELECT (public.p6_admin_audit_delegation_management('10000000-0000-4000-8000-000000000001',NULL,:'grant_id')->'rows'->0->>'revoked_at')=:'revoked_at' AS verified \gset
\if :verified
\else
 \quit 3
\endif
RESET ROLE;
UPDATE public.canonical_access_grants SET revoked_at=now() WHERE effect='deny';
SET ROLE authenticated;
SET app.actor='20000000-0000-4000-8000-000000000002';
SELECT public.assert_delegation_denied(
 $$SELECT public.p6_admin_delegated_audit('10000000-0000-4000-8000-000000000001')$$,'GRANT_DENIED');
RESET ROLE;
\ir admin-submodule-delegation-rollback.sql
DO $$BEGIN
 IF to_regprocedure('public.p6_admin_delegated_audit(uuid,integer)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_audit_delegation_capability(uuid)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_audit_delegation(uuid,text,uuid,text,timestamptz)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_command(text,uuid,text,uuid,text,jsonb)') IS NULL
 OR 3<>(SELECT count(*) FROM public.canonical_audit_events WHERE action_key IN
 ('admin.create_audit_delegation','admin.revoke_audit_delegation','admin.audit.read.delegated'))
 OR 2<>(SELECT count(*) FROM public.canonical_access_grants WHERE revoked_at IS NOT NULL)
 THEN RAISE EXCEPTION 'delegation rollback altered other contracts or records'; END IF;
END$$;
SELECT 'ADMIN AUDIT DELEGATION CREATE/READ/VETO/REVOKE/ROLLBACK QUALIFIED' AS proof;
