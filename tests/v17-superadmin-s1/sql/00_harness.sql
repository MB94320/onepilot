\set ON_ERROR_STOP on

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END
$roles$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth AUTHORIZATION postgres;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE
AS $function$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$function$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, service_role;

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  slug text UNIQUE
);
CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  role text NOT NULL DEFAULT 'member',
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE public.s1_business_resources (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  label text NOT NULL
);
ALTER TABLE public.s1_business_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY s1_business_members_only ON public.s1_business_resources
FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.organization_members membership
  WHERE membership.organization_id = s1_business_resources.organization_id
    AND membership.user_id = auth.uid()
));
GRANT SELECT ON public.s1_business_resources TO authenticated;

INSERT INTO auth.users (id, email) VALUES
  ('10000000-0000-4000-8000-000000000001', 'founder@test.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'approver@test.invalid'),
  ('10000000-0000-4000-8000-000000000003', 'ordinary-a@test.invalid'),
  ('10000000-0000-4000-8000-000000000004', 'owner-b@test.invalid'),
  ('10000000-0000-4000-8000-000000000005', 'rollback@test.invalid');
INSERT INTO public.organizations (id, name, slug) VALUES
  ('20000000-0000-4000-8000-000000000001', 'Synthetic A', 'synthetic-a'),
  ('20000000-0000-4000-8000-000000000002', 'Synthetic B', 'synthetic-b');
INSERT INTO public.organization_members (organization_id, user_id, role) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'member'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004', 'owner'),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000005', 'owner');
INSERT INTO public.s1_business_resources (id, organization_id, label) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'A resource'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'B resource');
