\set ON_ERROR_STOP on
\ir admin-tenant-membership-archive.test.pg.sql
\ir admin-tenant-membership-archive.sql

CREATE TABLE auth.users(id uuid PRIMARY KEY,role text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
INSERT INTO auth.users(id,role,email_confirmed_at,raw_app_meta_data)
 SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'authenticated',now(),
 CASE WHEN i=17 THEN '{}'::jsonb ELSE '{"p6one_demo360_bootstrap":"rstazhtzkfftspusooqc/20000000-0000-4000-8000-000000000001/member"}'::jsonb END
 FROM generate_series(1,18) i;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true),'iss',current_setting('fixture.issuer',true))
$$;
ALTER TABLE public.organizations ADD COLUMN name text NOT NULL DEFAULT 'Synthetic company',ADD COLUMN slug text,
 ADD COLUMN type text NOT NULL DEFAULT 'company',ADD COLUMN updated_at timestamptz NOT NULL DEFAULT statement_timestamp();
UPDATE public.organizations SET slug='qa-administrator-test' WHERE id='10000000-0000-4000-8000-000000000001';
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_audit_events ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.authorization_audit_logs(user_id uuid,target_user_id uuid,organization_id uuid,module_key text,action_key text,
 resource_type text,resource_id uuid,decision text,decision_source text,reason text,session_id uuid,metadata jsonb);
ALTER TABLE public.authorization_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.p6_admin_platform_organization_registry(integer,text,text) RETURNS jsonb LANGUAGE sql AS $$ SELECT NULL::jsonb $$;
\ir admin-platform-organization-designation.sql
\ir admin-platform-organization-members.sql

INSERT INTO public.authorization_audit_logs(user_id,target_user_id,organization_id,module_key,action_key,resource_type,resource_id,decision,decision_source,reason,session_id,metadata)
VALUES('20000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
 'administration','organization_created','organization','10000000-0000-4000-8000-000000000001','allow','platform_superadmin',
 'Synthetic company creation','20000000-0000-4000-8000-000000000006','{"slug":"qa-administrator-test","first_role":"owner","type":"company"}');
DELETE FROM public.organization_members WHERE organization_id='10000000-0000-4000-8000-000000000001'
 AND user_id='20000000-0000-4000-8000-000000000006';
INSERT INTO public.organization_members(organization_id,user_id,role,status,ends_at)
SELECT '10000000-0000-4000-8000-000000000001',('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'member','active',
 CASE WHEN i=18 THEN now()-interval '1 hour' END FROM generate_series(16,18) i;
INSERT INTO public.organization_members(organization_id,user_id,role,status)
 VALUES('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000016','member','active');
CREATE TEMP TABLE admin_role_baseline AS SELECT md5(prosrc) body,proacl::text acl,proowner owner
 FROM pg_proc WHERE oid='p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure;

\ir admin-platform-company-administrator.sql

CREATE FUNCTION public.fixture_company_admin(p_target int,p_tenant int DEFAULT 1,p_expected text DEFAULT 'member',p_new text DEFAULT 'admin')
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.p6_admin_command(p_scope=>'platform',p_tenant=>('10000000-0000-4000-8000-00000000000'||p_tenant)::uuid,
  p_action=>'set_membership_role',p_target=>('20000000-0000-4000-8000-'||lpad(p_target::text,12,'0'))::uuid,
  p_reason=>'Identify a synthetic administrator',p_payload=>jsonb_build_object('role',p_new,'expected_role',p_expected))
$$;
SET ROLE authenticated;
SET fixture.actor='20000000-0000-4000-8000-000000000006';
SET fixture.aal='aal2';
SET fixture.session='active';
SET fixture.issuer='https://rstazhtzkfftspusooqc.supabase.co/auth/v1';
DO $$
DECLARE assigned jsonb; revoked jsonb; members jsonb;
BEGIN
 members:=public.p6_admin_platform_organization_members('10000000-0000-4000-8000-000000000001')->'members';
 IF NOT members@>'[{"user_id":"20000000-0000-4000-8000-000000000016","can_manage_administrator":true},
  {"user_id":"20000000-0000-4000-8000-000000000001","can_manage_administrator":false},
  {"user_id":"20000000-0000-4000-8000-000000000017","can_manage_administrator":false},
  {"user_id":"20000000-0000-4000-8000-000000000018","can_manage_administrator":false}]'::jsonb
 THEN RAISE EXCEPTION 'eligibility projection widened or did not match the command'; END IF;
 BEGIN PERFORM public.fixture_company_admin(16,2); RAISE EXCEPTION 'cross-company write succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'TENANT_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_admin(1); RAISE EXCEPTION 'company owner became mutable';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_admin(6); RAISE EXCEPTION 'self-elevation succeeded';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_admin(17); RAISE EXCEPTION 'non-fixture account became mutable';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_admin(18); RAISE EXCEPTION 'expired membership became mutable';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF; END;
 BEGIN PERFORM public.fixture_company_admin(16,p_new=>'owner'); RAISE EXCEPTION 'unsupported owner assignment';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'VALIDATION_ERROR' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal1',false);
 BEGIN PERFORM public.fixture_company_admin(16); RAISE EXCEPTION 'AAL1 became authorized';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'MFA_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.aal','aal2',false),set_config('fixture.actor','20000000-0000-4000-8000-000000000003',false);
 BEGIN PERFORM public.fixture_company_admin(16); RAISE EXCEPTION 'ordinary admin acquired platform authority';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'ROLE_DENIED' THEN RAISE; END IF; END;
 PERFORM set_config('fixture.actor','20000000-0000-4000-8000-000000000006',false);
 assigned:=public.fixture_company_admin(16);
 BEGIN PERFORM public.fixture_company_admin(16); RAISE EXCEPTION 'stale assignment succeeded';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'CONFLICT' THEN RAISE; END IF; END;
 revoked:=public.fixture_company_admin(16,p_expected=>'admin',p_new=>'member');
 IF assigned#>>'{result,role}' IS DISTINCT FROM 'admin' OR revoked#>>'{result,role}' IS DISTINCT FROM 'member'
    OR revoked#>>'{audit_context,authority_source}' IS DISTINCT FROM 'platform_superadmin'
    OR revoked#>>'{audit_context,active_context}' IS NOT NULL OR revoked#>>'{audit_context,session_id}' IS NULL
 THEN RAISE EXCEPTION 'platform role audit receipt mismatch'; END IF;
 IF NOT (public.p6_admin_platform_organization_members('10000000-0000-4000-8000-000000000001')->'members')
  @>'[{"user_id":"20000000-0000-4000-8000-000000000016","role":"member","can_manage_administrator":true}]'::jsonb
 THEN RAISE EXCEPTION 'canonical member readback did not match receipt'; END IF;
END
$$;
RESET ROLE;
\ir admin-platform-company-administrator-rollback.sql
DO $$
BEGIN
 IF EXISTS(SELECT FROM admin_role_baseline old JOIN pg_proc active ON active.oid='p6one_admin_membership.operate(text,uuid,text,uuid,text,jsonb)'::regprocedure
   WHERE md5(active.prosrc)<>old.body OR active.proacl::text IS DISTINCT FROM old.acl OR active.proowner IS DISTINCT FROM old.owner)
 OR to_regnamespace('p6one_admin_company_administrator') IS NOT NULL
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid='p6one_admin_organization_members.read_page(uuid,uuid)'::regprocedure)
       IS DISTINCT FROM '919686691d25a5d6eb4b32d2ddd96339'
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='admin.set_membership_role' AND metadata->>'scope'='platform')<>2
 OR (SELECT count(*) FROM public.organization_members WHERE user_id='20000000-0000-4000-8000-000000000016' AND role='member')<>2
 THEN RAISE EXCEPTION 'rollback or isolation mismatch'; END IF;
END
$$;
\echo ADMIN_PLATFORM_COMPANY_ADMINISTRATOR_PASS
