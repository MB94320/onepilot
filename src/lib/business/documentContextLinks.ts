/**
 * Open the canonical document catalogue for Project references.
 *
 * The current catalogue supports a module filter, but no project/object
 * relation. Keep the tenant and honest module scope only; never manufacture a
 * project folder or a projectId filter that the GED cannot enforce.
 */
export function projectDocumentCatalogueHref(organization: string) {
  const query = new URLSearchParams({ ged_module: "projects" });
  return `/${encodeURIComponent(organization)}/documents/bibliotheque?${query}`;
}
