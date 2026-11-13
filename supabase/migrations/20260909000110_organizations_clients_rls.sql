-- S1.2 derived candidate: historical 20260707003000_organizations_clients_rls.sql with Platform Superadmin bypass removed.
-- Superadmin remains subject to organization membership, explicit ACL/ABAC and RLS.
-- CANDIDATE ONLY - CLONE VALIDATED, NEVER APPLIED TO ONEPILOT REMOTE IN PHASE 1A.4.
BEGIN;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.organizations FROM anon, authenticated;
REVOKE ALL ON TABLE public.clients FROM anon, authenticated;

DROP POLICY IF EXISTS "Authenticated users can create organizations" ON public.organizations;
DROP POLICY IF EXISTS "Members can view their organizations" ON public.organizations;
DROP POLICY IF EXISTS "Owners can update their organizations" ON public.organizations;
DROP POLICY IF EXISTS organizations_member_select ON public.organizations;
DROP POLICY IF EXISTS organizations_owner_admin_update ON public.organizations;

CREATE POLICY organizations_member_select
  ON public.organizations
  FOR SELECT TO authenticated
  USING (
    public.is_organization_member(id)
  );

CREATE POLICY organizations_owner_admin_update
  ON public.organizations
  FOR UPDATE TO authenticated
  USING (public.has_organization_role(id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_organization_role(id, ARRAY['owner', 'admin']));

-- No authenticated INSERT policy: organization provisioning is server-only.
-- No authenticated DELETE policy: direct application deletion is forbidden.
GRANT SELECT, UPDATE ON TABLE public.organizations TO authenticated;

DROP POLICY IF EXISTS "Autoriser lecture" ON public.clients;
DROP POLICY IF EXISTS clients_tenant_select ON public.clients;
DROP POLICY IF EXISTS clients_tenant_insert ON public.clients;
DROP POLICY IF EXISTS clients_tenant_update ON public.clients;
DROP POLICY IF EXISTS clients_tenant_delete ON public.clients;

CREATE POLICY clients_tenant_select
  ON public.clients
  FOR SELECT TO authenticated
  USING (
    organization_id IS NOT NULL
    AND (
      public.is_organization_member(organization_id)
    )
  );

CREATE POLICY clients_tenant_insert
  ON public.clients
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IS NOT NULL
    AND public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'direction'])
  );

CREATE POLICY clients_tenant_update
  ON public.clients
  FOR UPDATE TO authenticated
  USING (
    organization_id IS NOT NULL
    AND public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'direction'])
  )
  WITH CHECK (
    organization_id IS NOT NULL
    AND public.has_organization_role(organization_id, ARRAY['owner', 'admin', 'direction'])
  );

CREATE POLICY clients_tenant_delete
  ON public.clients
  FOR DELETE TO authenticated
  USING (
    organization_id IS NOT NULL
    AND public.has_organization_role(organization_id, ARRAY['owner', 'admin'])
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clients TO authenticated;

COMMIT;
