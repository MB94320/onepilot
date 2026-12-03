\set ON_ERROR_STOP on
DO $$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END
$$;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_session_read;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.actor',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('test.aal',true))
$$;
CREATE FUNCTION p6one_session_read.require_active(boolean) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.session',true),'')::uuid
$$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,role text,email_confirmed_at timestamptz,deleted_at timestamptz,
 banned_until timestamptz,raw_app_meta_data jsonb NOT NULL DEFAULT '{}');
CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users);
CREATE TABLE public.platform_superadmins(user_id uuid PRIMARY KEY REFERENCES auth.users);
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM public.platform_superadmins WHERE user_id=auth.uid())
$$;
CREATE TABLE public.organizations(id uuid PRIMARY KEY,name text NOT NULL,slug text UNIQUE,type text NOT NULL,owner_user_id uuid REFERENCES auth.users);
CREATE TABLE public.organization_members(organization_id uuid REFERENCES public.organizations,user_id uuid REFERENCES auth.users,
 role text NOT NULL,status text NOT NULL,revoked_at timestamptz,suspended_at timestamptz,PRIMARY KEY(organization_id,user_id));
CREATE TABLE public.authorization_audit_logs(user_id uuid,target_user_id uuid,organization_id uuid,module_key text,action_key text,
 resource_type text,resource_id uuid,decision text,decision_source text,reason text CONSTRAINT audit_accepts_reason CHECK(reason<>'simulate audit failure'),
 session_id uuid,metadata jsonb);
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorization_audit_logs ENABLE ROW LEVEL SECURITY;
INSERT INTO auth.users(id,role,email_confirmed_at,raw_app_meta_data) VALUES
 ('10000000-0000-4000-8000-000000000001','authenticated',now(),'{}'),
 ('10000000-0000-4000-8000-000000000002','authenticated',now(),jsonb_build_object('p6one_demo360_bootstrap','rstazhtzkfftspusooqc/10000000-0000-4000-8000-000000000009/owner')),
 ('10000000-0000-4000-8000-000000000003','authenticated',now(),'{}');
INSERT INTO public.profiles SELECT id FROM auth.users;
INSERT INTO public.platform_superadmins VALUES('10000000-0000-4000-8000-000000000001');

\ir admin-platform-organization-create.sql

DO $$
BEGIN
 IF has_function_privilege('anon','public.p6_admin_create_organization(uuid,text,text,uuid,text)','execute')
    OR has_function_privilege('service_role','public.p6_admin_create_organization(uuid,text,text,uuid,text)','execute')
    OR NOT has_function_privilege('authenticated','public.p6_admin_create_organization(uuid,text,text,uuid,text)','execute')
 THEN RAISE EXCEPTION 'RPC migration ACL mismatch'; END IF;
END
$$;
SET ROLE authenticated;
DO $$
DECLARE
 v_actor uuid := '10000000-0000-4000-8000-000000000001';
 v_owner uuid := '10000000-0000-4000-8000-000000000002';
 v_real uuid := '10000000-0000-4000-8000-000000000003';
 v_org uuid := '10000000-0000-4000-8000-000000000004';
 v_other uuid := '10000000-0000-4000-8000-000000000005';
 v_reason text := 'Synthetic V7 acceptance';
 v_actual jsonb;
BEGIN
 PERFORM set_config('test.actor',v_real::text,false),set_config('test.aal','aal2',false),
  set_config('test.session','10000000-0000-4000-8000-000000000008',false);
 BEGIN
  PERFORM public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_owner,v_reason);
  RAISE EXCEPTION 'ordinary actor unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.actor',v_actor::text,false),set_config('test.aal','aal1',false);
 BEGIN
  PERFORM public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_owner,v_reason);
  RAISE EXCEPTION 'AAL1 unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.aal','aal2',false),set_config('test.session','',false);
 BEGIN
  PERFORM public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_owner,v_reason);
  RAISE EXCEPTION 'stale session unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'SESSION_REQUIRED' THEN RAISE; END IF;
 END;
 PERFORM set_config('test.session','10000000-0000-4000-8000-000000000008',false);
 BEGIN
  PERFORM public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_real,v_reason);
  RAISE EXCEPTION 'non-DEMO owner unexpectedly authorized';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'OWNER_NOT_ELIGIBLE' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_admin_create_organization(v_org,'QA Company','production-company',v_owner,v_reason);
  RAISE EXCEPTION 'unbounded slug unexpectedly authorized';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM<>'VALIDATION_ERROR' THEN RAISE; END IF;
 END;
 v_actual := public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_owner,v_reason);
 IF v_actual IS DISTINCT FROM jsonb_build_object('id',v_org,'name','QA Company','slug','qa-example','ownerId',v_owner)
    OR v_actual IS DISTINCT FROM public.p6_admin_create_organization(v_org,'QA Company','qa-example',v_owner,v_reason)
 THEN RAISE EXCEPTION 'creation or idempotent retry mismatch'; END IF;
 BEGIN
  PERFORM public.p6_admin_create_organization(v_other,'QA Company','qa-example',v_owner,v_reason);
  RAISE EXCEPTION 'duplicate organization unexpectedly created';
 EXCEPTION WHEN unique_violation THEN
  IF SQLERRM<>'ORGANIZATION_CONFLICT' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.p6_admin_create_organization(v_other,'QA Atomic Failure','qa-failed',v_owner,'simulate audit failure');
  RAISE EXCEPTION 'failed audit unexpectedly accepted';
 EXCEPTION WHEN check_violation THEN
  IF SQLERRM NOT LIKE '%audit_accepts_reason%' THEN RAISE; END IF;
 END;
END
$$;
RESET ROLE;

DO $$
BEGIN
 IF (SELECT count(*) FROM public.organizations)<>1
  OR (SELECT count(*) FROM public.organization_members)<>1
  OR (SELECT count(*) FROM public.authorization_audit_logs)<>1
  OR NOT EXISTS(SELECT FROM public.organizations o JOIN public.organization_members m ON m.organization_id=o.id
    WHERE o.slug='qa-example' AND o.owner_user_id=m.user_id AND m.role='owner' AND m.status='active')
  OR NOT EXISTS(SELECT FROM public.authorization_audit_logs a JOIN public.organizations o ON o.id=a.organization_id
    WHERE a.action_key='organization_created' AND a.target_user_id=o.owner_user_id AND a.session_id IS NOT NULL)
 THEN RAISE EXCEPTION 'organization, ownership, or audit persistence mismatch'; END IF;
END
$$;

\ir admin-platform-organization-create-rollback.sql

DO $$
BEGIN
 IF to_regprocedure('public.p6_admin_create_organization(uuid,text,text,uuid,text)') IS NOT NULL
    OR to_regnamespace('p6one_admin_organization_create') IS NOT NULL
    OR (SELECT count(*) FROM public.organizations)<>1
    OR (SELECT count(*) FROM public.authorization_audit_logs)<>1
    OR (SELECT count(*) FROM public.organization_members)<>1
 THEN RAISE EXCEPTION 'rollback must remove only the provisioning command'; END IF;
END
$$;
