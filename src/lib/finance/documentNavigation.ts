import {documentCataloguePath,normalizedDocumentSearchQuery} from '../business/documentReferences.ts';

type FinanceDocumentSearch = Pick<URLSearchParams,'getAll'> | Record<string,string|string[]|undefined>;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function values(search:FinanceDocumentSearch,key:string) {
 const getAll=(search as {getAll?:unknown}).getAll;
 if(typeof getAll==='function')return (getAll as (name:string)=>string[]).call(search,key);
 const value=(search as Record<string,string|string[]|undefined>)[key];
 return Array.isArray(value)?value:typeof value==='string'?[value]:[];
}

function appendStrictSelection(query:URLSearchParams,key:string,requested:string[]) {
 if(requested.length===0)return;
 if(requested.length===1&&uuid.test(requested[0]))query.set(key,requested[0].toLowerCase());
 else {
  query.append(key,'invalid');
  if(requested.length>1)query.append(key,'invalid');
 }
}

export function unscopedDocumentLibraryHref(organization:string) {
 return documentCataloguePath(organization);
}

/** Enter the canonical tenant GED through the protected Finance route.
 * Only display context is forwarded. The destination re-authorizes Documents
 * READ and resolves fiche/version identifiers against its accessible rows. */
export function financeDocumentLibraryHref(organization:string,search:FinanceDocumentSearch={}) {
 const query=new URLSearchParams({ged_module:'finance',ged_origin:'finance-documents'});
 const layout=values(search,'ged_layout');
 if(layout.length===1&&(layout[0]==='cards'||layout[0]==='table'))query.set('ged_layout',layout[0]);
 const requestedSearch=values(search,'ged_q');
 const normalized=requestedSearch.length===1?normalizedDocumentSearchQuery(requestedSearch[0]):null;
 if(normalized)query.set('ged_q',normalized);
 const documents=values(search,'ged_document');
 appendStrictSelection(query,'ged_document',documents);
 if(documents.length>0)appendStrictSelection(query,'ged_version',values(search,'ged_version'));
 return unscopedDocumentLibraryHref(organization)+'?'+query.toString();
}

export function financeDocumentContextRows<Row extends Readonly<{module_key?:unknown}>>(rows:readonly Row[]) {
 return rows.filter(row=>row.module_key==='finance');
}

export const financeDocumentContextCopy={
 FR:{title:'Documents Finance',description:'Vous consultez les fiches Finance du catalogue GED accessible. Le périmètre Finance est conservé lorsque vous effacez les filtres.',back:'Retour à Finance',library:'Ouvrir toute la bibliothèque accessible'},
 EN:{title:'Finance documents',description:'You are viewing Finance records from the accessible document catalogue. Clearing filters keeps the Finance scope.',back:'Back to Finance',library:'Open the full accessible library'},
} as const;

export function getFinanceDocumentContextCopy(language:'FR'|'EN') {
 return financeDocumentContextCopy[language];
}
