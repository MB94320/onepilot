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

/** Return from a GED catalogue search to the active P6ONE Pulse document
 * intention. Only the display query is carried; no document data or right is. */
export function documentPulseSearchHref(organization:string,query:string) {
 const search=new URLSearchParams({assistant_domain:'ged',assistant_intent:'ged-find'});
 const normalized=query.trim();
 if(normalized&&normalized.length<=120&&!/[\u0000-\u001f]/.test(normalized))search.set('assistant_document',normalized);
 return `/${encodeURIComponent(organization)}/documents/automatisations?${search.toString()}`;
}
