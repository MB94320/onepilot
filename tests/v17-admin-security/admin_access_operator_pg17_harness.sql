\set ON_ERROR_STOP on

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA auth;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;

CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE TABLE public.organizations (id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  role text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  PRIMARY KEY (organization_id, user_id)
);
CREATE FUNCTION public.has_organization_role(target_organization_id uuid, allowed_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = target_organization_id
      AND user_id = auth.uid() AND status = 'active' AND role = ANY(allowed_roles)
  )
$$;

CREATE TABLE public.platform_superadmins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id), status text NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(), ends_at timestamptz,
  suspended_at timestamptz, revoked_at timestamptz
);
CREATE FUNCTION public.is_platform_superadmin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.platform_superadmins
    WHERE user_id=auth.uid() AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL
      AND starts_at <= statement_timestamp() AND (ends_at IS NULL OR ends_at > statement_timestamp())
  )
$$;

CREATE TABLE public.platform_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid REFERENCES auth.users(id), employee_id uuid, external_email text,
  module_key text NOT NULL, submodule_keys text[] NOT NULL DEFAULT '{}',
  action_keys text[] NOT NULL DEFAULT '{}', access_level text NOT NULL DEFAULT 'view'
    CHECK (access_level IN ('view','edit','admin')),
  can_export boolean NOT NULL DEFAULT false, can_share boolean NOT NULL DEFAULT false,
  effect text NOT NULL DEFAULT 'allow', status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','suspended')),
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(), ends_at timestamptz,
  suspended_at timestamptz, archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

CREATE TABLE public.authorization_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  user_id uuid REFERENCES auth.users(id), target_user_id uuid REFERENCES auth.users(id),
  organization_id uuid REFERENCES public.organizations(id), module_key text NOT NULL,
  submodule_key text, action_key text NOT NULL, resource_type text, resource_id uuid,
  decision text NOT NULL CHECK (decision IN ('allow','deny')), reason text NOT NULL,
  decision_source text NOT NULL CHECK (decision_source IN ('grant','membership_role','platform_superadmin','role_simulation','system')),
  request_id text, session_id text, metadata jsonb NOT NULL DEFAULT '{}'
);
CREATE FUNCTION public.prevent_authorization_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'AUTHORIZATION_AUDIT_LOG_IMMUTABLE' USING ERRCODE='42501'; END $$;
CREATE TRIGGER prevent_authorization_audit_mutation BEFORE UPDATE OR DELETE ON public.authorization_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.prevent_authorization_audit_mutation();

REVOKE ALL ON public.platform_access_grants, public.authorization_audit_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.platform_access_grants TO authenticated;

INSERT INTO auth.users(id) VALUES
  ('10000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003'),
  ('10000000-0000-0000-0000-000000000004');
INSERT INTO public.organizations(id,name) VALUES
  ('20000000-0000-0000-0000-000000000001','Tenant A'),
  ('20000000-0000-0000-0000-000000000002','Tenant B');
INSERT INTO public.organization_members(organization_id,user_id,role) VALUES
  ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','admin'),
  ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003','member');
INSERT INTO public.platform_superadmins(user_id,status) VALUES
  ('10000000-0000-0000-0000-000000000001','active');
INSERT INTO public.platform_access_grants(id,organization_id,user_id,module_key,submodule_keys,action_keys,access_level) VALUES
  ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004','projects',ARRAY['portfolio'],ARRAY['view'],'view'),
  ('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004','finance',ARRAY['margins'],ARRAY['view'],'view');

\ir /proof/20260911000100_admin_user_access_operators.sql

CREATE FUNCTION public.test_assert(condition boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT COALESCE(condition,false) THEN RAISE EXCEPTION 'ASSERTION_FAILED: %',message; END IF; END $$;

SELECT public.test_assert(has_function_privilege('authenticated','public.operate_platform_access_grant(uuid,text,text,text,text[],text[],boolean,boolean,timestamptz,timestamptz,boolean)','EXECUTE'),'authenticated may execute operator');
SELECT public.test_assert(NOT has_function_privilege('anon','public.operate_platform_access_grant(uuid,text,text,text,text[],text[],boolean,boolean,timestamptz,timestamptz,boolean)','EXECUTE'),'anon denied');
SELECT public.test_assert(NOT has_function_privilege('service_role','public.operate_platform_access_grant(uuid,text,text,text,text[],text[],boolean,boolean,timestamptz,timestamptz,boolean)','EXECUTE'),'service role is not an auth bypass');
SELECT public.test_assert(NOT has_table_privilege('authenticated','public.platform_access_grants','UPDATE'),'direct authenticated update remains denied');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
SELECT public.operate_platform_access_grant('30000000-0000-0000-0000-000000000001','MODIFY_ACCESS','Superadmin approved scoped edit','edit',ARRAY['portfolio','timeline'],ARRAY['view','edit'],true,false,NULL,NULL,false);
SELECT public.operate_platform_access_grant('30000000-0000-0000-0000-000000000001','SUSPEND_ACCESS','Superadmin approved suspension');
SELECT public.operate_platform_access_grant('30000000-0000-0000-0000-000000000001','REACTIVATE_ACCESS','Superadmin approved reactivation');
RESET ROLE;
SELECT public.test_assert((SELECT access_level='edit' AND status='active' AND suspended_at IS NULL FROM public.platform_access_grants WHERE id='30000000-0000-0000-0000-000000000001'),'modify suspend reactivate persisted');
SELECT public.test_assert((SELECT count(*)=3 FROM public.authorization_audit_logs WHERE resource_id='30000000-0000-0000-0000-000000000001'),'each superadmin operation audited');
SELECT public.test_assert((SELECT metadata ? 'previous' AND metadata ? 'new' FROM public.authorization_audit_logs WHERE action_key='modify_access'),'audit has previous and new state');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
SELECT public.operate_platform_access_grant('30000000-0000-0000-0000-000000000001','SUSPEND_ACCESS','Tenant admin approved suspension');
RESET ROLE;
SELECT public.test_assert((SELECT decision_source='membership_role' FROM public.authorization_audit_logs WHERE action_key='suspend_access' ORDER BY occurred_at DESC LIMIT 1),'tenant admin audit source');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
DO $$
BEGIN
  BEGIN
    PERFORM public.operate_platform_access_grant('30000000-0000-0000-0000-000000000002','SUSPEND_ACCESS','Forbidden cross tenant attempt');
    RAISE EXCEPTION 'cross tenant operation unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
DO $$
BEGIN
  BEGIN
    PERFORM public.operate_platform_access_grant('30000000-0000-0000-0000-000000000001','REACTIVATE_ACCESS','Forbidden ordinary user attempt');
    RAISE EXCEPTION 'ordinary user operation unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

SELECT public.test_assert((SELECT status='active' FROM public.platform_access_grants WHERE id='30000000-0000-0000-0000-000000000002'),'cross tenant target unchanged');
SELECT public.test_assert((SELECT status='suspended' FROM public.platform_access_grants WHERE id='30000000-0000-0000-0000-000000000001'),'ordinary user target unchanged');

DO $$
BEGIN
  BEGIN
    UPDATE public.authorization_audit_logs SET reason='tampered';
    RAISE EXCEPTION 'audit update unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT 'ADMIN_ACCESS_OPERATOR_PG17_PASS' AS result;
