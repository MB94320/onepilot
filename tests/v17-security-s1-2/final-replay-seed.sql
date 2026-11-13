-- Sanitized local-only authorization fixture: 2 organizations, 2 memberships,
-- 6 employees and 4 grants. No remote identifier or secret is present.
INSERT INTO auth.users (id, email, role, aud) VALUES
  ('10000000-0000-4000-8000-000000000001', 'founder@test.invalid', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-000000000002', 'tenant-b-owner@test.invalid', 'authenticated', 'authenticated');

INSERT INTO public.organizations (id, name, slug, owner_user_id) VALUES
  ('20000000-0000-4000-8000-000000000001', 'Sanitized organization A', 's12-org-a', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'Sanitized organization B', 's12-org-b', '10000000-0000-4000-8000-000000000002');

INSERT INTO public.organization_members (organization_id, user_id, role) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'owner');

INSERT INTO public.hr_employees (id, organization_id, user_id, employee_number, first_name, last_name) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'S12-A-01', 'Test', 'Founder'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', NULL, 'S12-A-02', 'Test', 'Member'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', NULL, 'S12-A-03', 'Test', 'Viewer'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'S12-B-01', 'Test', 'Owner B'),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', NULL, 'S12-B-02', 'Test', 'Member B'),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000002', NULL, 'S12-B-03', 'Test', 'Viewer B');

INSERT INTO public.platform_access_grants (
  id, organization_id, employee_id, user_id, module_key, submodule_keys,
  access_level, status, starts_at, permission_matrix, effect, action_keys
) VALUES
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'projects', ARRAY['portfolio'], 'edit', 'active', now()-interval '1 day', '{}', 'allow', ARRAY['view','edit','archive']),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', NULL, 'projects', ARRAY['portfolio'], 'view', 'active', now()-interval '1 day', '{}', 'allow', ARRAY['view']),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'projects', ARRAY['portfolio'], 'edit', 'active', now()-interval '1 day', '{}', 'deny', ARRAY['archive']),
  ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', NULL, 'hr', ARRAY['absence'], 'view', 'active', now()-interval '1 day', '{}', 'allow', ARRAY['view']);

CREATE TABLE public.s12_business_resources (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  label text NOT NULL
);
ALTER TABLE public.s12_business_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY s12_business_members_only ON public.s12_business_resources
FOR SELECT TO authenticated USING (public.is_organization_member(organization_id));
GRANT SELECT ON public.s12_business_resources TO authenticated;
INSERT INTO public.s12_business_resources VALUES
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Tenant A'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Tenant B');
