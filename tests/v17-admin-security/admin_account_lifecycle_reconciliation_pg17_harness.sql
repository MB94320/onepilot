\set ON_ERROR_STOP on

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF; END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users(
  id uuid PRIMARY KEY,
  email text NOT NULL,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;

CREATE TABLE public.profiles(
  id uuid PRIMARY KEY REFERENCES auth.users(id), email text NOT NULL,
  full_name text, name text, updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE public.organization_members(
  organization_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES auth.users(id),
  role text NOT NULL, status text NOT NULL DEFAULT 'active', starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz, suspended_at timestamptz, revoked_at timestamptz,
  access_type text NOT NULL DEFAULT 'internal', module_keys text[] NOT NULL DEFAULT '{}',
  entitlement_keys text[] NOT NULL DEFAULT '{}', scope_keys text[] NOT NULL DEFAULT '{}',
  justification text, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY(organization_id,user_id)
);
CREATE TABLE public.hr_employees(
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, user_id uuid,
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(), updated_by uuid
);
CREATE TABLE public.platform_access_grants(
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, employee_id uuid, user_id uuid,
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE public.admin_user_invitations(
  id uuid PRIMARY KEY, organization_id uuid NOT NULL, email text NOT NULL,
  first_name text, last_name text, intended_role text NOT NULL, access_type text NOT NULL,
  module_keys text[] NOT NULL DEFAULT '{}', entitlement_keys text[] NOT NULL DEFAULT '{}', scope_keys text[] NOT NULL DEFAULT '{}',
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(), ends_at timestamptz,
  status text NOT NULL, invited_user_id uuid, invited_by uuid NOT NULL,
  reason text NOT NULL, expires_at timestamptz NOT NULL, sent_at timestamptz,
  accepted_at timestamptz, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(), resource_id uuid, access_record_id uuid
);
CREATE TABLE public.authorization_audit_logs(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  user_id uuid, target_user_id uuid, organization_id uuid, module_key text, submodule_key text,
  action_key text, resource_type text, resource_id uuid, decision text, reason text,
  decision_source text CHECK(decision_source IN ('grant','membership_role','platform_superadmin','role_simulation','system')), metadata jsonb
);
CREATE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.has_organization_role(uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;

\ir /proof/20260913000200_admin_account_lifecycle_reconciliation.sql

INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('10000000-0000-4000-8000-000000000001','inviter@example.test',now(),'{}'),
 ('10000000-0000-4000-8000-000000000002','amel@example.test',now(),'{"first_name":"Amel","last_name":"Kebbati"}');
INSERT INTO public.hr_employees(id,organization_id) VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
INSERT INTO public.platform_access_grants(id,organization_id,employee_id) VALUES
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
INSERT INTO public.admin_user_invitations(
 id,organization_id,email,first_name,last_name,intended_role,access_type,module_keys,entitlement_keys,scope_keys,
 status,invited_user_id,invited_by,reason,expires_at,resource_id,access_record_id
) VALUES(
 '50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','amel@example.test','Amel','Kebbati',
 'admin','exceptional',ARRAY['commerce'],ARRAY['view','edit'],ARRAY['commerce:prospects'],'sent',
 '10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',
 'Authorized lifecycle test',now()+interval '1 day','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001'
);

SET request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
SELECT public.reconcile_admin_account_lifecycle(
 NULL,
 '10000000-0000-4000-8000-000000000002',
 'Verified self completion lifecycle test'
);

DO $assert$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id='10000000-0000-4000-8000-000000000002' AND email='amel@example.test') THEN RAISE EXCEPTION 'profile missing'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id='20000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000002' AND status='active' AND role='admin' AND module_keys=ARRAY['commerce']) THEN RAISE EXCEPTION 'membership missing'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id='30000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'resource link missing'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.platform_access_grants WHERE id='40000000-0000-4000-8000-000000000001' AND user_id='10000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'grant link missing'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.admin_user_invitations WHERE id='50000000-0000-4000-8000-000000000001' AND status='accepted' AND accepted_at IS NOT NULL) THEN RAISE EXCEPTION 'invitation not accepted'; END IF;
  IF (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='account_lifecycle_reconciled')<>1 THEN RAISE EXCEPTION 'audit mismatch'; END IF;
  IF (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='account_lifecycle_linkage_reconciled')<>1 THEN RAISE EXCEPTION 'linkage audit mismatch'; END IF;
END
$assert$;

-- Idempotent retry: no duplicate membership or audit.
SELECT public.reconcile_admin_account_lifecycle(
 '50000000-0000-4000-8000-000000000001',
 '10000000-0000-4000-8000-000000000002',
 'Verified self completion lifecycle retry'
);
DO $assert$
BEGIN
  IF (SELECT count(*) FROM public.organization_members WHERE user_id='10000000-0000-4000-8000-000000000002')<>1 THEN RAISE EXCEPTION 'membership duplicated'; END IF;
  IF (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='account_lifecycle_reconciled')<>1 THEN RAISE EXCEPTION 'audit duplicated'; END IF;
  IF (SELECT count(*) FROM public.authorization_audit_logs WHERE action_key='account_lifecycle_linkage_reconciled')<>1 THEN RAISE EXCEPTION 'linkage audit duplicated'; END IF;
END
$assert$;

SELECT 'ADMIN_ACCOUNT_LIFECYCLE_RECONCILIATION_PG17_PASS' AS result;
