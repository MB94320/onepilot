\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text NOT NULL, email_confirmed_at timestamptz);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true),'')::uuid
$$;
CREATE TABLE public.organizations (id uuid PRIMARY KEY, name text NOT NULL, type text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL REFERENCES public.organizations(id), user_id uuid NOT NULL REFERENCES auth.users(id),
  role text NOT NULL, status text NOT NULL DEFAULT 'active', suspended_at timestamptz, revoked_at timestamptz,
  starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz, PRIMARY KEY (organization_id,user_id)
);
CREATE TABLE public.admin_user_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations(id),
  email text NOT NULL, status text NOT NULL DEFAULT 'pending', revoked_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days', invited_user_id uuid REFERENCES auth.users(id),
  resource_id uuid, access_record_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.platform_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, user_id uuid,
  employee_id uuid, external_email text,
  module_key text NOT NULL DEFAULT 'administration', action_keys text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active', starts_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz,
  suspended_at timestamptz, archived_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.hr_employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid REFERENCES auth.users(id), professional_email text, personal_email text,
  updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid REFERENCES auth.users(id)
);
CREATE TABLE public.platform_superadmins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id), status text NOT NULL, starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz, suspended_at timestamptz, revoked_at timestamptz
);
CREATE OR REPLACE FUNCTION public.is_platform_superadmin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public,auth SET row_security=off AS $$
  SELECT EXISTS (SELECT 1 FROM public.platform_superadmins s WHERE s.user_id=auth.uid() AND s.status='active'
    AND s.suspended_at IS NULL AND s.revoked_at IS NULL AND s.starts_at<=now() AND (s.ends_at IS NULL OR s.ends_at>now()))
$$;
CREATE OR REPLACE FUNCTION public.has_organization_role(p_organization_id uuid,p_roles text[]) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,auth SET row_security=off AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id=p_organization_id
    AND m.user_id=auth.uid() AND m.role=ANY(p_roles) AND m.status='active' AND m.suspended_at IS NULL
    AND m.revoked_at IS NULL AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now()))
$$;

INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
 ('00000000-0000-4000-8000-000000000001','founder@example.test',now()),
 ('00000000-0000-4000-8000-000000000002','owner@example.test',now()),
 ('00000000-0000-4000-8000-000000000003','member@example.test',now()),
 ('00000000-0000-4000-8000-000000000004','outsider@example.test',now()),
 ('00000000-0000-4000-8000-000000000005','resource-link@example.test',now());
INSERT INTO public.organizations(id,name,type) VALUES
 ('10000000-0000-4000-8000-000000000001','OnePilot Demo','company'),
 ('10000000-0000-4000-8000-000000000002','Tenant B','company');
INSERT INTO public.organization_members(organization_id,user_id,role) VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','owner'),
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','member');
INSERT INTO public.platform_superadmins(user_id,status) VALUES ('00000000-0000-4000-8000-000000000001','active');
INSERT INTO public.hr_employees(organization_id,user_id,professional_email) VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','different@example.test'),
 ('10000000-0000-4000-8000-000000000001',NULL,'resource@example.test');

-- The dedicated provisioning harness validates the complete canonical
-- operator. This bounded stub lets the product-acceptance harness exercise the
-- v2 email-establishment wrapper without duplicating the lifecycle fixture.
CREATE OR REPLACE FUNCTION public.provision_admin_resource_account(
  uuid,uuid,uuid,uuid,uuid,text,text,text[],text[],text[],timestamptz,timestamptz,text
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,auth SET row_security=off
AS $$ SELECT jsonb_build_object('status','linked','user_id',$2,'resource_id',$4,'access_record_id',$5) $$;
