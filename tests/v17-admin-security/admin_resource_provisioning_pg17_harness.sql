\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA auth;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF; END $$;

CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TABLE public.organizations (id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE public.organization_members (organization_id uuid NOT NULL REFERENCES public.organizations(id), user_id uuid NOT NULL REFERENCES auth.users(id), role text NOT NULL, status text NOT NULL DEFAULT 'active', starts_at timestamptz, ends_at timestamptz, PRIMARY KEY(organization_id,user_id));
CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id));
CREATE TABLE public.hr_employees (id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES public.organizations(id), user_id uuid REFERENCES auth.users(id), employee_number text NOT NULL, first_name text NOT NULL, last_name text NOT NULL, professional_email text, personal_email text, updated_at timestamptz NOT NULL DEFAULT statement_timestamp(), updated_by uuid REFERENCES auth.users(id));
CREATE TABLE public.platform_superadmins (user_id uuid PRIMARY KEY REFERENCES auth.users(id), status text NOT NULL, starts_at timestamptz NOT NULL DEFAULT statement_timestamp(), ends_at timestamptz, suspended_at timestamptz, revoked_at timestamptz);
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$ SELECT EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=auth.uid() AND status='active' AND suspended_at IS NULL AND revoked_at IS NULL) $$;
CREATE FUNCTION public.has_organization_role(target_organization_id uuid, allowed_roles text[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth AS $$ SELECT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=target_organization_id AND user_id=auth.uid() AND status='active' AND role=ANY(allowed_roles)) $$;
CREATE TABLE public.platform_access_grants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations(id), employee_id uuid REFERENCES public.hr_employees(id), user_id uuid REFERENCES auth.users(id), external_email text, module_key text NOT NULL, submodule_keys text[] NOT NULL DEFAULT '{}', action_keys text[] NOT NULL DEFAULT '{}', access_level text NOT NULL DEFAULT 'view', can_export boolean NOT NULL DEFAULT false, can_share boolean NOT NULL DEFAULT false, effect text NOT NULL DEFAULT 'allow', status text NOT NULL DEFAULT 'active', starts_at timestamptz NOT NULL DEFAULT statement_timestamp(), ends_at timestamptz, suspended_at timestamptz, revoked_at timestamptz, archived_at timestamptz, granted_by uuid REFERENCES auth.users(id), updated_at timestamptz NOT NULL DEFAULT statement_timestamp());
CREATE TABLE public.authorization_audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(), user_id uuid REFERENCES auth.users(id), target_user_id uuid REFERENCES auth.users(id), organization_id uuid REFERENCES public.organizations(id), module_key text NOT NULL, submodule_key text, action_key text NOT NULL, resource_type text, resource_id uuid, decision text NOT NULL, reason text NOT NULL, decision_source text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}');
CREATE FUNCTION public.prevent_authorization_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'AUTHORIZATION_AUDIT_LOG_IMMUTABLE' USING ERRCODE='42501'; END $$;
CREATE TRIGGER authorization_audit_immutable BEFORE UPDATE OR DELETE ON public.authorization_audit_logs FOR EACH ROW EXECUTE FUNCTION public.prevent_authorization_audit_mutation();

\ir /proof/20260911000200_admin_v1_remote_completion.sql
\ir /proof/20260913000100_admin_resource_account_provisioning.sql

CREATE FUNCTION public.test_assert(condition boolean,message text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF NOT COALESCE(condition,false) THEN RAISE EXCEPTION 'ASSERTION_FAILED: %',message; END IF; END $$;
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('10000000-0000-4000-8000-000000000001','founder@example.invalid',statement_timestamp()),
 ('10000000-0000-4000-8000-000000000002','resource@example.invalid',statement_timestamp()),
 ('10000000-0000-4000-8000-000000000003','pending@example.invalid',NULL),
 ('10000000-0000-4000-8000-000000000004','ordinary@example.invalid',statement_timestamp());
INSERT INTO public.profiles(id) SELECT id FROM auth.users;
INSERT INTO public.organizations(id,name) VALUES ('20000000-0000-4000-8000-000000000001','Tenant A'),('20000000-0000-4000-8000-000000000002','Tenant B');
INSERT INTO public.platform_superadmins(user_id,status) VALUES ('10000000-0000-4000-8000-000000000001','active');
INSERT INTO public.organization_members(organization_id,user_id,role,status) VALUES ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','member','active');
INSERT INTO public.hr_employees(id,organization_id,employee_number,first_name,last_name,professional_email) VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','E-1','Resource','One','resource@example.invalid'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','E-2','Pending','Two','pending@example.invalid');
INSERT INTO public.platform_access_grants(id,organization_id,employee_id,module_key) VALUES ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','commerce');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.provision_admin_resource_account('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002',NULL,'30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','member','internal',ARRAY['commerce'],ARRAY['view'],ARRAY['prospects'],NULL,NULL,'Verified resource account provisioning');
RESET ROLE;
SELECT public.test_assert((SELECT user_id='10000000-0000-4000-8000-000000000002' FROM public.hr_employees WHERE id='30000000-0000-4000-8000-000000000001'),'resource linked');
SELECT public.test_assert((SELECT user_id='10000000-0000-4000-8000-000000000002' FROM public.platform_access_grants WHERE id='40000000-0000-4000-8000-000000000001'),'grant linked');
SELECT public.test_assert(EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000002'),'membership created');
SELECT public.test_assert(EXISTS(SELECT 1 FROM public.authorization_audit_logs WHERE action_key='resource_account_linked' AND target_user_id='10000000-0000-4000-8000-000000000002'),'link audited');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
SELECT public.prepare_admin_user_invitation('20000000-0000-4000-8000-000000000001','pending@example.invalid','Pending','Two','member','internal',ARRAY['projects'],ARRAY['view'],ARRAY['portfolio'],NULL,NULL,'Pending verified provisioning') AS invitation_id \gset
SELECT public.provision_admin_resource_account('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',:'invitation_id','30000000-0000-4000-8000-000000000002',NULL,'member','internal',ARRAY['projects'],ARRAY['view'],ARRAY['portfolio'],NULL,NULL,'Pending verified provisioning');
RESET ROLE;
SELECT public.test_assert(NOT EXISTS(SELECT 1 FROM public.organization_members WHERE user_id='10000000-0000-4000-8000-000000000003'),'unverified user has no membership');
SELECT public.test_assert((SELECT status='sent' AND resource_id='30000000-0000-4000-8000-000000000002' FROM public.admin_user_invitations WHERE id=:'invitation_id'),'pending resource recorded');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.provision_admin_resource_account('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003',NULL,'30000000-0000-4000-8000-000000000002',NULL,'member','internal',ARRAY[]::text[],ARRAY[]::text[],ARRAY[]::text[],NULL,NULL,'Forbidden ordinary provisioning');
    RAISE EXCEPTION 'ordinary user unexpectedly provisioned';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT public.test_assert(has_function_privilege('authenticated','public.provision_admin_resource_account(uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text)','EXECUTE'),'authenticated execute');
SELECT public.test_assert(NOT has_function_privilege('anon','public.provision_admin_resource_account(uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text)','EXECUTE'),'anon denied');
SELECT public.test_assert(NOT has_function_privilege('service_role','public.provision_admin_resource_account(uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text)','EXECUTE'),'service role denied');
SELECT 'ADMIN_RESOURCE_PROVISIONING_PG17_PASS' AS result;
