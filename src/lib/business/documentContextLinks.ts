import {documentCataloguePath,normalizeDocumentIdentifier,normalizeDocumentSearchPage,normalizedDocumentSearchQuery,type DocumentVersionRead} from './documentReferences.ts';
export {normalizeDocumentIdentifier} from './documentReferences.ts';
import {auditEvidenceReturnHref} from '../projects/auditWorkspaceNavigation.ts';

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
export function documentPulseSearchHref(organization:string,query:string,page=1,documentId?:string) {
 const search=new URLSearchParams({assistant_domain:'ged',assistant_intent:'ged-find'});
 const normalized=normalizedDocumentSearchQuery(query);
 if(normalized){
  search.set('assistant_document',normalized);
  search.set('assistant_document_search','open');
  if(Number.isSafeInteger(page)&&page>1&&page<=999999)search.set('assistant_document_page',String(page));
  const source=normalizeDocumentIdentifier(documentId);
  if(source)search.set('assistant_search_document',source);
 }
 return `/${encodeURIComponent(organization)}/documents/automatisations?${search.toString()}`;
}

export function documentPulseCatalogueReturnHref(organization:string,origin:string,isReview:boolean,search:string,page=1,documentId?:string) {
 if(origin==='pulse-review'&&isReview)return documentPulseReviewHref(organization);
 if(origin==='pulse-search'&&!isReview&&normalizedDocumentSearchQuery(search))return documentPulseSearchHref(organization,search,page,documentId);
 return null;
}

export function readDocumentPulseReturn(organization:string,search:Pick<URLSearchParams,'getAll'>,isReview:boolean) {
 const [origin]=search.getAll('ged_origin');
 const dedicated=search.getAll('ged_pulse_q');
 const current=search.getAll('ged_q');
 const pages=search.getAll('ged_pulse_page');
 if(search.getAll('ged_origin').length!==1||dedicated.length>1||pages.length>1||!dedicated.length&&current.length>1)return null;
 const isReviewOrigin=origin==='pulse-review'&&isReview;
 const isSearchOrigin=origin==='pulse-search'&&!isReview;
 if(isReviewOrigin||isSearchOrigin){
  const source=search.getAll(isReviewOrigin?'ged_pulse_review_document':'ged_pulse_search_document');
  const opened=search.getAll('ged_document');
  if(source.length>1||opened.length>1)return null;
  const id=source.length===1?normalizeDocumentIdentifier(source[0]):null;
  const openedId=opened.length===1?normalizeDocumentIdentifier(opened[0]):null;
  if(source.length===1&&!id)return null;
  const exact=id&&(!opened.length||openedId===id)?id:undefined;
  return isReviewOrigin?documentPulseReviewHref(organization,exact):
   documentPulseCatalogueReturnHref(organization,origin,isReview,dedicated[0]??current[0]??'',normalizeDocumentSearchPage(pages[0]??''),exact);
 }
 return null;
}

export function documentReviewFromPulseHref(organization:string,documentId:string) {
 const query=new URLSearchParams({ged_view:'review',ged_origin:'pulse-review'});
 const id=normalizeDocumentIdentifier(documentId);
 if(id){query.set('ged_document',id);query.set('ged_pulse_review_document',id);}
 return '/'+encodeURIComponent(organization)+'/documents/bibliotheque?'+query.toString();
}

export function documentPulseReviewHref(organization:string,documentId?:string) {
 const query=new URLSearchParams({assistant_domain:'ged',assistant_intent:'ged-review',assistant_review:'open'});
 const id=documentId?normalizeDocumentIdentifier(documentId):null;
 if(id)query.set('assistant_review_document',id);
 return '/'+encodeURIComponent(organization)+'/documents/automatisations?'+query.toString();
}

/** A URL cursor can highlight only the one entry proven by the current queue read. */
export function documentPulseReviewSelection<Row extends {id:string}>(rows:readonly Row[],value:string) {
 const id=normalizeDocumentIdentifier(value);
 if(!id)return null;
 const matches=rows.filter(row=>row.id===id);
 return matches.length===1?matches[0]:null;
}

const qualityEvidenceFields = [
 'view','q','status','category','owner',
 'table.quality-documents.search','table.quality-documents.view','table.quality-documents.filters',
 'table.quality-documents.sort','table.quality-documents.direction',
] as const;
const qualityEvidenceContextLimit = 9000;
function qualityEvidenceContext(
 organization:string,documentId:string,search:Pick<URLSearchParams,'getAll'>,versionId:string|null,
){
 const context=new URLSearchParams({ged_document:documentId});
 if(versionId)context.set('quality_version',versionId);
 const auditValues=search.getAll('auditContext');
 const auditHref=auditValues.length===1?auditEvidenceReturnHref(organization,auditValues[0]):null;
 if(auditHref){
  context.set('auditContext',auditHref.slice(auditHref.indexOf('?')+1));
  if(context.toString().length>qualityEvidenceContextLimit)context.delete('auditContext');
 }
 for(const key of qualityEvidenceFields){
  const [value,...duplicates]=search.getAll(key);
  if(!value||duplicates.length||/[\u0000-\u001f\u007f]/.test(value))continue;
  context.set(key,value);
  if(context.toString().length>qualityEvidenceContextLimit)context.delete(key);
 }
 return context;
}

/** Keep the original evidence cursor separate from the editable GED selection. */
export function qualityEvidenceDocumentHref(
 organization:string,documentId:string,search:Pick<URLSearchParams,'getAll'>,versionId?:string,
){
 const document=normalizeDocumentIdentifier(documentId);
 const version=versionId?normalizeDocumentIdentifier(versionId):null;
 if(!document||(versionId&&!version))return null;
 const query=new URLSearchParams({
  ged_origin:'quality-evidence',
  ged_quality_context:qualityEvidenceContext(organization,document,search,version).toString(),
 });
 if(version)query.set('ged_version',version);
 return documentCataloguePath(organization,document)+'&'+query;
}

/** Propose one freshly verified GED version to the Quality evidence reader.
 * This is navigation only: Quality must re-read the document and version with
 * its own tenant/module authorities before presenting them as evidence. */
export function documentQualityEvidenceCandidateHref(
 organization:string,documentId:string,versionId:string,
){
 const document=normalizeDocumentIdentifier(documentId);
 const version=normalizeDocumentIdentifier(versionId);
 if(!organization.trim()||!document||!version)return null;
 const query=new URLSearchParams({view:'register',ged_document:document,quality_version:version});
 return '/'+encodeURIComponent(organization)+'/qualite/documents?'+query;
}

export function readQualityEvidenceReturn(
 organization:string,documentId:string,search:Pick<URLSearchParams,'getAll'>,
){
 const origin=search.getAll('ged_origin');
 const values=search.getAll('ged_quality_context');
 if(origin.length!==1||origin[0]!=='quality-evidence'||values.length!==1||values[0].length>qualityEvidenceContextLimit)return null;
 const context=new URLSearchParams(values[0]);
 const documents=context.getAll('ged_document');
 const selected=normalizeDocumentIdentifier(documentId);
 if(!selected||documents.length!==1||documents[0]!==selected)return null;
 const versions=context.getAll('quality_version');
 const version=versions.length===1?normalizeDocumentIdentifier(versions[0]):null;
 return '/'+encodeURIComponent(organization)+'/qualite/documents?'+qualityEvidenceContext(organization,selected,context,version);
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
 if(id&&!normalizeDocumentIdentifier(id))return {id:null,ambiguous:false,invalid:true} as const;
 return {id:id.toLowerCase()||null,ambiguous:false} as const;
}

export function documentVersionComparison(versions:readonly DocumentVersionRead[],selectedId:string|null,comparisonId:string|null) {
 if(!selectedId||!comparisonId||selectedId===comparisonId)return null;
 const selected=versions.filter(version=>version.id===selectedId);
 const comparison=versions.filter(version=>version.id===comparisonId);
 return selected.length===1&&comparison.length===1?{selected:selected[0],comparison:comparison[0]}:null;
}

export function documentVersionComparisonSwap(versions:readonly DocumentVersionRead[],selectedId:string|null,comparisonId:string|null) {
 const comparison=documentVersionComparison(versions,selectedId,comparisonId);
 return comparison?{selectedVersionId:comparison.comparison.id,comparisonVersionId:comparison.selected.id}:null;
}
