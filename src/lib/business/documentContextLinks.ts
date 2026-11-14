import {normalizedDocumentSearchQuery,type DocumentVersionRead} from './documentReferences.ts';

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

/** Return to the Pulse search, requesting a fresh read of the same valid query. */
export function documentPulseSearchHref(organization:string,query:string) {
 const search=new URLSearchParams({assistant_domain:'ged',assistant_intent:'ged-find'});
 const normalized=normalizedDocumentSearchQuery(query);
 if(normalized){
  search.set('assistant_document',normalized);
  search.set('assistant_document_search','open');
 }
 return `/${encodeURIComponent(organization)}/documents/automatisations?${search.toString()}`;
}

export function documentPulseCatalogueReturnHref(organization:string,origin:string,isReview:boolean,search:string) {
 if(origin==='pulse-review'&&isReview)return documentPulseReviewHref(organization);
 if(origin==='pulse-search'&&!isReview&&normalizedDocumentSearchQuery(search))return documentPulseSearchHref(organization,search);
 return null;
}

export function readDocumentPulseReturn(organization:string,search:Pick<URLSearchParams,'getAll'>,isReview:boolean) {
 const [origin]=search.getAll('ged_origin');
 const dedicated=search.getAll('ged_pulse_q');
 const current=search.getAll('ged_q');
 if(search.getAll('ged_origin').length!==1||dedicated.length>1||!dedicated.length&&current.length>1)return null;
 return documentPulseCatalogueReturnHref(organization,origin,isReview,dedicated[0]??current[0]??'');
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

/** Never let repeated URL values choose an arbitrary document version after refresh. */
export function readDocumentCatalogueVersion(search:Pick<URLSearchParams,'getAll'>,key:'ged_version'|'ged_compare_version'='ged_version'){
 const values=search.getAll(key);
 if(values.length>1)return {id:null,ambiguous:true} as const;
 const id=values[0]?.trim()??'';
 if(id&&!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return {id:null,ambiguous:false,invalid:true} as const;
 return {id:id.toLowerCase()||null,ambiguous:false} as const;
}

export function documentVersionComparison(versions:readonly DocumentVersionRead[],selectedId:string|null,comparisonId:string|null) {
 if(!selectedId||!comparisonId||selectedId===comparisonId)return null;
 const selected=versions.filter(version=>version.id===selectedId);
 const comparison=versions.filter(version=>version.id===comparisonId);
 return selected.length===1&&comparison.length===1?{selected:selected[0],comparison:comparison[0]}:null;
}
