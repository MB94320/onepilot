\set ON_ERROR_STOP on

CREATE SCHEMA auth;
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.actor', true), '')::uuid $$;

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  role text NOT NULL DEFAULT 'member',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz,
  suspended_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE public.platform_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid REFERENCES auth.users(id),
  employee_id uuid,
  external_email text,
  external_name text,
  module_key text NOT NULL,
  submodule_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  action_keys text[] NOT NULL DEFAULT ARRAY[]::text[],
  access_level text NOT NULL DEFAULT 'view',
  status text NOT NULL DEFAULT 'active',
  effect text NOT NULL DEFAULT 'allow',
  can_export boolean NOT NULL DEFAULT false,
  can_share boolean NOT NULL DEFAULT false,
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz,
  suspended_at timestamptz,
  archived_at timestamptz,
  permission_matrix jsonb NOT NULL DEFAULT '{}'::jsonb,
  granted_by uuid REFERENCES auth.users(id),
  justification text,
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE TABLE public.platform_superadmins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'active',
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz,
  suspended_at timestamptz,
  revoked_at timestamptz
);

CREATE TABLE public.authorization_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  target_user_id uuid,
  organization_id uuid,
  module_key text NOT NULL,
  submodule_key text,
  action_key text NOT NULL,
  resource_type text,
  resource_id uuid,
  decision text NOT NULL,
  reason text NOT NULL,
  decision_source text NOT NULL,
  request_id text,
  session_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

CREATE OR REPLACE FUNCTION public.is_platform_superadmin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_superadmins p
    WHERE p.user_id = auth.uid() AND p.status = 'active'
      AND p.suspended_at IS NULL AND p.revoked_at IS NULL
      AND p.starts_at <= statement_timestamp()
      AND (p.ends_at IS NULL OR p.ends_at > statement_timestamp())
  )
$$;

CREATE OR REPLACE FUNCTION public.has_organization_role(target_organization_id uuid, allowed_roles text[]) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = target_organization_id AND m.user_id = auth.uid()
      AND m.role = ANY(allowed_roles) AND m.status = 'active'
      AND m.suspended_at IS NULL AND m.revoked_at IS NULL
      AND m.starts_at <= statement_timestamp()
      AND (m.ends_at IS NULL OR m.ends_at > statement_timestamp())
  )
$$;

CREATE OR REPLACE FUNCTION public.test_assert(ok boolean, label text) RETURNS void
LANGUAGE plpgsql AS $$ BEGIN IF NOT ok THEN RAISE EXCEPTION 'ASSERTION_FAILED: %', label; END IF; END $$;

INSERT INTO auth.users(id) VALUES
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000004'),
  ('10000000-0000-4000-8000-000000000005'),
  ('10000000-0000-4000-8000-000000000006');
INSERT INTO public.organizations(id,name) VALUES
  ('20000000-0000-4000-8000-000000000001','Tenant A'),
  ('20000000-0000-4000-8000-000000000002','Tenant B');
INSERT INTO public.organization_members(organization_id,user_id,role) VALUES
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner'),
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','admin'),
  ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','member'),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','owner'),
  ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005','member');
INSERT INTO public.platform_superadmins(user_id) VALUES ('10000000-0000-4000-8000-000000000001');
INSERT INTO public.platform_access_grants(id,organization_id,user_id,module_key,action_keys) VALUES
  ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','projects',ARRAY['view']);

GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON public.organization_members, public.platform_access_grants TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_superadmin(), public.has_organization_role(uuid,text[]) TO authenticated;
