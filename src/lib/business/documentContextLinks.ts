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

export function documentReviewFromPulseHref(organization:string,documentId:string) {
 const query=new URLSearchParams({ged_view:'review',ged_document:documentId,ged_origin:'pulse-review'});
 return '/'+encodeURIComponent(organization)+'/documents/bibliotheque?'+query.toString();
}

export function documentPulseReviewHref(organization:string) {
 return '/'+encodeURIComponent(organization)+'/documents/automatisations?assistant_domain=ged&assistant_intent=ged-review&assistant_review=open';
}

export type DocumentCatalogueSelectionState='none'|'loading'|'accessible'|'unavailable';

/** A deep-linked fiche is accessible only when it is present in the current
 * tenant-scoped catalogue response. Missing rows never trigger a broader read. */
export function documentCatalogueSelectionState(
 requestedId:string,
 rows:readonly Readonly<{id?:unknown}>[],
 catalogueReady:boolean,
):DocumentCatalogueSelectionState {
 const id=requestedId.trim();
 if(!id)return 'none';
 if(!catalogueReady)return 'loading';
 return rows.some(row=>String(row.id??'')===id)?'accessible':'unavailable';
}
