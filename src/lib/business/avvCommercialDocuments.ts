import {commerceRecordId} from './commerceContinuity.ts';
import {commercialDocumentSearchLimit} from './commercialDocumentRegister.ts';

export type AvvCommercialDocument={id:string;type:'quote'|'order';reference:string;title:string;status:string};

function record(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

function documentFields(row:unknown):AvvCommercialDocument|null {
 if(!record(row)||typeof row.id!=='string'||commerceRecordId(row.id)!==row.id||(row.type!=='quote'&&row.type!=='order')||
    typeof row.reference!=='string'||typeof row.title!=='string'||typeof row.status!=='string'||row.status.toUpperCase()==='ARCHIVED')return null;
 return {id:row.id,type:row.type,reference:row.reference,title:row.title,status:row.status};
}

/** Source data must match all three canonical identities before a document link is offered. */
export function avvCommercialDocumentProjection(rows:readonly unknown[],tenant:string,opportunity:string,party:string){
 const documents:AvvCommercialDocument[]=[];
 for(const row of rows){
  if(!record(row)||row.organization_id!==tenant||row.opportunity_id!==opportunity||row.third_party_id!==party)return null;
  const document=documentFields({...row,type:row.document_type});
  if(!document)return null;
  documents.push(document);
 }
 return documents;
}

export function avvCommercialDocumentsSource(value:unknown,tenant:string,opportunity:string){
 if(!record(value)||value.tenant!==tenant||value.opportunity!==opportunity||!Array.isArray(value.documents))return null;
 const documents=value.documents.map(documentFields);
 const valid=documents.filter(document=>document!==null);
 return valid.length===documents.length&&new Set(valid.map(document=>document.id)).size===valid.length?valid:null;
}

export function avvCommercialDocumentHref(orgId:string,document:AvvCommercialDocument){
 const reference=document.reference.trim();
 if(!orgId||commerceRecordId(document.id)!==document.id)return null;
 const query=new URLSearchParams({section:'documents',type:document.type,documentKind:document.type});
 if(reference&&reference.length<=commercialDocumentSearchLimit)query.set('documentSearch',reference);
 query.set(document.type==='quote'?'costingQuoteId':'orderSheetId',document.id);
 return `/${encodeURIComponent(orgId)}/commerce/workflow?${query}`;
}
