import {normalizeSearch} from '../p6-ui/search.ts';
import {documentVersionRequestPath,normalizeDocumentIdentifier,normalizeDocumentSearchPage,normalizedDocumentSearchQuery,type DocumentReviewEntry,type DocumentVersionRead} from './documentReferences.ts';

export const assistantDocumentPageSize=20;

export type AssistantDocumentSearchEntry={
 id:string;code:string;title:string;owner:string|null;status:string|null;
 fileReferenced?:boolean;
};

export type AssistantDocumentEvidenceCoverage={
 state:'complete'|'partial';fileReferenced:boolean|null;versionCount:number;latestVersion:DocumentVersionRead|null;
};

/** Keeps a Pulse source selection inside the exact, freshly projected search
 * result. The caller persists only the opaque document id; no file metadata or
 * content is promoted into the workspace URL. */
export function assistantDocumentSourceSelection(rows:readonly AssistantDocumentSearchEntry[],documentId:string){
 const id=normalizeDocumentIdentifier(documentId);
 if(!id)return null;
 const matches=rows.filter(row=>row.id===id);
 return matches.length===1?{assistant_search_document:id,assistant_search_version:''} as const:null;
}

export function assistantDocumentReviewEntries(value:unknown):DocumentReviewEntry[]{
 if(!Array.isArray(value))throw Error('CATALOGUE_INCOMPLETE');
 const seen=new Set<string>();
 return value.map((entry:unknown)=>{
  if(!entry||typeof entry!=='object'||Array.isArray(entry))throw Error('CATALOGUE_INCOMPLETE');
  const {id,code,title,status}=entry as Record<string,unknown>;
  const documentId=normalizeDocumentIdentifier(id);
  if(!documentId||seen.has(documentId)||typeof code!=='string'||!code.trim()||typeof title!=='string'||!title.trim()
   ||(status!=='review'&&status!=='pending'))throw Error('CATALOGUE_INCOMPLETE');
  seen.add(documentId);
  return {id:documentId,code,title,status};
 });
}

export function assistantDocumentPage(rows:readonly AssistantDocumentSearchEntry[],pageValue:string,sourceValue:string){
 const pageCount=Math.max(1,Math.ceil(rows.length/assistantDocumentPageSize));
 const sourceId=normalizeDocumentIdentifier(sourceValue);
 const indexes=rows.flatMap((row,index)=>sourceId&&row.id===sourceId?[index]:[]);
 const selectedIndex=indexes.length===1?indexes[0]:null;
 const page=selectedIndex===null?Math.min(normalizeDocumentSearchPage(pageValue),pageCount)-1:
  Math.floor(selectedIndex/assistantDocumentPageSize);
 const start=page*assistantDocumentPageSize;
 return {page,pageCount,results:rows.slice(start,start+assistantDocumentPageSize),
  selected:selectedIndex===null?null:rows[selectedIndex]};
}

/** Projects only allowlisted catalogue metadata already returned by the guarded
 * GED route. It never returns file locations, descriptions or internal tags. */
export function assistantDocumentSearch(rows:readonly unknown[],query:string,sourceValue=''){
 const normalized=normalizedDocumentSearchQuery(query);
 if(!normalized)throw Error('DOCUMENT_SEARCH_INVALID');
 const needle=normalizeSearch(normalized);
 const sourceId=normalizeDocumentIdentifier(sourceValue);
 const candidates=rows.flatMap(row=>{
  if(!row||typeof row!=='object')return [];
  const value=row as Record<string,unknown>;
  const id=normalizeDocumentIdentifier(value.id);
  if(!id||typeof value.code!=='string'||typeof value.title!=='string')return [];
  const owner=typeof value.owner_name==='string'&&value.owner_name.trim()?value.owner_name.trim():null;
  const status=typeof value.status==='string'&&value.status.trim()?value.status.trim():null;
  return [{id,code:value.code,title:value.title,owner,status,
   ...(typeof value.fileReferenced==='boolean'?{fileReferenced:value.fileReferenced}:{}),
  } satisfies AssistantDocumentSearchEntry];
 });
 const ids=new Map<string,number>();
 for(const row of candidates)ids.set(row.id,(ids.get(row.id)??0)+1);
 const uniqueRows=candidates.filter(row=>ids.get(row.id)===1);
 const matches=uniqueRows.filter(row=>normalizeSearch([row.code,row.title,row.owner??''].join(' ')).includes(needle));
 const detachedSource=matches.some(row=>row.id===sourceId)?null:uniqueRows.find(row=>row.id===sourceId)??null;
 return {rows:matches,total:matches.length,detachedSource};
}

export function assistantDocumentEvidenceVersions(value:unknown):DocumentVersionRead[]{
 if(!Array.isArray(value))throw Error('DOCUMENT_EVIDENCE_INCOMPLETE');
 const ids=new Set<string>(),numbers=new Set<number>();
 return value.map(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item))throw Error('DOCUMENT_EVIDENCE_INCOMPLETE');
  const row=item as Record<string,unknown>;
  const id=normalizeDocumentIdentifier(row.id);
  const number=row.number;
  const status=typeof row.status==='string'?row.status.trim():'';
  const createdAt=typeof row.createdAt==='string'?row.createdAt:'';
  if(!id||ids.has(id)||typeof number!=='number'||!Number.isInteger(number)||number<1||numbers.has(number)
    ||!status||!createdAt||!Number.isFinite(Date.parse(createdAt)))throw Error('DOCUMENT_EVIDENCE_INCOMPLETE');
  ids.add(id);numbers.add(number);
  return {id,number,status,createdAt};
 });
}

export async function readAssistantDocumentEvidenceVersions(orgId:string,documentId:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const id=normalizeDocumentIdentifier(documentId);
 if(!orgId||!id)throw Error('DOCUMENT_EVIDENCE_INCOMPLETE');
 const response=await fetcher(documentVersionRequestPath(orgId,id,'catalogue'),{cache:'no-store',credentials:'same-origin',signal});
 if(!response.ok)throw Error(response.status===401?'unauthorized':response.status===403?'forbidden':'unavailable');
 const payload=await response.json().catch(()=>{throw Error('incomplete');});
 signal.throwIfAborted();
 try{return assistantDocumentEvidenceVersions(payload?.versions);}catch{throw Error('incomplete');}
}

export function assistantDocumentEvidenceCoverage(source:AssistantDocumentSearchEntry,versions:unknown):AssistantDocumentEvidenceCoverage{
 const verified=assistantDocumentEvidenceVersions(versions);
 const latestVersion=verified.reduce<DocumentVersionRead|null>((latest,version)=>!latest||version.number>latest.number?version:latest,null);
 const fileReferenced=typeof source.fileReferenced==='boolean'?source.fileReferenced:null;
 return {state:fileReferenced===true&&latestVersion?'complete':'partial',fileReferenced,versionCount:verified.length,latestVersion};
}

export function assistantDocumentEvidenceResult(source:AssistantDocumentSearchEntry,versions:unknown){
 try{return {state:'available' as const,coverage:assistantDocumentEvidenceCoverage(source,versions)};}
 catch{return {state:'incomplete' as const,coverage:null};}
}
