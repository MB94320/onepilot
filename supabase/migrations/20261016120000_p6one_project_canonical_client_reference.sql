-- Forward-only reference to the existing Commerce third-party master.
-- Historical project_clients/client_id and all project rows are retained unchanged.
-- No inferred matching, backfill, role, grant, policy or service changes.
BEGIN;

ALTER TABLE public.external_organizations
  ADD CONSTRAINT external_organizations_tenant_id_identity_key
  UNIQUE (organization_id, id);

ALTER TABLE public.project_projects
  ADD COLUMN client_organization_id uuid;

ALTER TABLE public.project_projects
  ADD CONSTRAINT project_projects_canonical_client_tenant_fkey
  FOREIGN KEY (organization_id, client_organization_id)
  REFERENCES public.external_organizations (organization_id, id)
  ON DELETE RESTRICT;

COMMENT ON COLUMN public.project_projects.client_organization_id IS
  'Canonical Commerce third-party reference. Nullable for historical/internal projects; no inferred mapping from legacy client_id.';

NOTIFY pgrst, 'reload schema';
COMMIT;
