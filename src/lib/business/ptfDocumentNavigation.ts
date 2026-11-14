import {commerceOrderVersionOffset,commerceRecordId} from './commerceContinuity.ts';
import {documentCataloguePath} from './documentReferences.ts';

export const ptfDocumentContext={ptfQuoteId:'',ptfDocumentId:'',ptfVersionId:'',ptfVersionOffset:''};

export function readPtfDocumentContext(query:Pick<URLSearchParams,'getAll'>){
 const keys=Object.keys(ptfDocumentContext) as (keyof typeof ptfDocumentContext)[];
 const values=Object.fromEntries(keys.map(key=>[key,query.getAll(key)])) as Record<keyof typeof ptfDocumentContext,string[]>;
 const present=keys.some(key=>values[key].length>0);
 const quote=commerceRecordId(values.ptfQuoteId[0]);
 const document=commerceRecordId(values.ptfDocumentId[0]);
 const version=commerceRecordId(values.ptfVersionId[0]);
 const offset=commerceOrderVersionOffset(values.ptfVersionOffset[0]);
 if(keys.some(key=>values[key].length>1)||!quote||Boolean(values.ptfDocumentId.length)!==Boolean(values.ptfVersionId.length)
    ||Boolean(values.ptfDocumentId.length)&&(!document||!version)||Boolean(values.ptfVersionOffset.length)&&(!version||String(offset)!==values.ptfVersionOffset[0]))return {present,source:null};
 return {present,source:{quote,document,version,offset}};
}

export function ptfCatalogueHref(orgId:string,quoteId:string,documentId:string,versionId:string,offset:number){
 const quote=commerceRecordId(quoteId),document=commerceRecordId(documentId),version=commerceRecordId(versionId);
 if(!orgId||!quote||!document||!version)return null;
 const params=new URLSearchParams({ged_origin:'commerce-ptf',ged_ptf_document:document,ged_ptf_quote:quote,ged_ptf_version:version});
 const page=commerceOrderVersionOffset(String(offset));
 if(page)params.set('ged_ptf_offset',String(page));
 return `${documentCataloguePath(orgId,document)}&${params}`;
}

export function ptfCatalogueReturnHref(orgId:string,record:{id:string;module_key?:string|null;category?:string|null},query:Pick<URLSearchParams,'getAll'>){
 const value=(key:string)=>{const values=query.getAll(key);return values.length===1?values[0]:null;};
 if(!orgId||record.module_key!=='commerce'||record.category!=='p6one_ptf_generated'||value('ged_origin')!=='commerce-ptf')return null;
 const document=commerceRecordId(record.id),quote=commerceRecordId(value('ged_ptf_quote')),version=commerceRecordId(value('ged_ptf_version'));
 if(!document||!quote||!version||value('ged_document')!==document||value('ged_ptf_document')!==document)return null;
 const offsets=query.getAll('ged_ptf_offset'),offset=commerceOrderVersionOffset(offsets[0]);
 if(offsets.length>1||offsets.length===1&&String(offset)!==offsets[0])return null;
 const context=new URLSearchParams({section:'documents',type:'quote',ptfQuoteId:quote,ptfDocumentId:document,ptfVersionId:version});
 if(offset)context.set('ptfVersionOffset',String(offset));
 return `/${encodeURIComponent(orgId)}/commerce/workflow?${context}`;
}

export type PtfGeneratedDocument={id:string;ptfVersionId:string;generatedAt:string};
export function ptfDocumentsForVersion(rows:readonly PtfGeneratedDocument[],versionId:string){
 return rows.filter(row=>commerceRecordId(row.id)===row.id&&row.ptfVersionId===versionId&&rows.filter(candidate=>candidate.id===row.id).length===1);
}

export async function readPtfDocumentVersion<T extends {ptfV1:boolean;total:number;versions:{id:string;status:string}[];generatedDocuments?:PtfGeneratedDocument[]}>(source:{document:string;version:string;offset:number},readPage:(offset:number)=>Promise<T>,signal:AbortSignal){
 const visited=new Set<string>();
 let total:number|undefined;
 const read=async(offset:number)=>{
  signal.throwIfAborted();
  const page=await readPage(offset);
  signal.throwIfAborted();
  total??=page.total;
  if(!page.ptfV1||!Number.isSafeInteger(total)||total<0||page.total!==total||!Array.isArray(page.versions)
    ||page.versions.length!==Math.min(10,Math.max(0,total-offset)))throw Error('PTF_VERSION_UNAVAILABLE');
  for(const row of page.versions){
   if(!commerceRecordId(row.id)||visited.has(row.id))throw Error('PTF_VERSION_UNAVAILABLE');
   visited.add(row.id);
  }
  const sourceVersion=page.versions.find(row=>row.id===source.version&&row.status==='APPROVED');
  if(!ptfDocumentsForVersion(page.generatedDocuments??[],source.version).some(row=>row.id===source.document))throw Error('PTF_VERSION_UNAVAILABLE');
  return sourceVersion?{page,offset}:null;
 };
 const first=await read(source.offset);
 if(first)return first;
 for(let offset=0;offset<Math.min(total??0,490);offset+=10){
  if(offset===source.offset)continue;
  const page=await read(offset);
  if(page)return page;
 }
 throw Error('PTF_VERSION_UNAVAILABLE');
}

export async function confirmPtfCatalogueReturn(orgId:string,href:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const query=new URLSearchParams(href.slice(href.indexOf('?')+1));
 const expected=`/${encodeURIComponent(orgId)}/commerce/workflow?`;
 const {source}=readPtfDocumentContext(query);
 if(!href.startsWith(expected)||!source?.document||!source.version)throw Error('PTF_VERSION_UNAVAILABLE');
 const response=await fetcher(`/api/organizations/${encodeURIComponent(orgId)}/business?${new URLSearchParams({module:'commerce',ptfQuote:source.quote,offset:'0'})}`,{
  signal,cache:'no-store',credentials:'same-origin',
 });
 if(!response.ok)throw Error('PTF_VERSION_UNAVAILABLE');
 const data=await response.json();
 if(data?.ptfV1!==true||!Array.isArray(data.generatedDocuments)||!ptfDocumentsForVersion(data.generatedDocuments,source.version).some(row=>row.id===source.document))throw Error('PTF_VERSION_UNAVAILABLE');
 signal.throwIfAborted();
 return href;
}

const fr={back:'Revenir à la version PTF source',title:'Proposition technique et financière',loading:'Lecture de la version PTF source…',unavailable:'Version PTF source indisponible',detail:'Le devis, cette version et le PDF associé doivent être accessibles pour ouvrir la proposition.',close:'Revenir au registre des devis',snapshot:'PDF de la version approuvée'};
const en:typeof fr={back:'Back to the source proposal version',title:'Technical and financial proposal',loading:'Reading the source proposal version…',unavailable:'Source proposal version unavailable',detail:'The quote, this version and its PDF must be accessible to open the proposal.',close:'Back to the quote register',snapshot:'PDF of the approved version'};
export const ptfDocumentCopy=(language:string)=>language==='EN'?en:fr;
