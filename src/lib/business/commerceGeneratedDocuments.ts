import {commerceOrderQuoteHref,commerceOrderVersionOffset,commerceRecordId} from './commerceContinuity.ts';
import {documentCataloguePath} from './documentReferences.ts';

export type CommercialGeneratedDocumentKind='TECHNICAL_SHEET'|'CLIENT_PROPOSAL'|'PTF_CLIENT_PROPOSAL';
type GeneratedDocument={id:string;kind:string;costingVersionId:string;generatedAt:string;classification:string};

export function costingGeneratedDocuments(rows:readonly GeneratedDocument[],versionId:unknown) {
 const version=commerceRecordId(versionId);
 if(!version)return [];
 const counts=new Map<string,number>();
 for(const row of rows){
  const id=commerceRecordId(row.id);
  if(id)counts.set(id,(counts.get(id)??0)+1);
 }
 return rows.flatMap<GeneratedDocument&{kind:CommercialGeneratedDocumentKind}>(row=>{
  const id=commerceRecordId(row.id);
  const kind:CommercialGeneratedDocumentKind|null=row.kind==='TECHNICAL_SHEET'&&row.classification==='INTERNAL'?'TECHNICAL_SHEET'
   :row.kind==='CLIENT_PROPOSAL'&&row.classification==='CLIENT'?'CLIENT_PROPOSAL':null;
  return id&&counts.get(id)===1&&kind&&row.costingVersionId===version?[{...row,id,kind}]:[];
 });
}

function uniqueValue(query:Pick<URLSearchParams,'getAll'>,key:string) {
 const values=query.getAll(key);
 return values.length===1?values[0]:null;
}

export function commerceGeneratedCatalogueHref(orgId:string,documentId:string,quoteId:string,costingVersion:string,origin?:Pick<URLSearchParams,'getAll'>) {
 const document=commerceRecordId(documentId),quote=commerceRecordId(quoteId),costing=commerceRecordId(costingVersion);
 if(!orgId||!document||!quote||!costing)return null;
 const query=new URLSearchParams({ged_origin:'commerce-costing',ged_commerce_document:document,ged_commerce_quote:quote,ged_commerce_costing:costing});
 if(origin&&uniqueValue(origin,'quoteOrigin')==='order'){
  const order=commerceRecordId(uniqueValue(origin,'sourceOrderId'));
  const version=commerceRecordId(uniqueValue(origin,'sourceOrderVersion'));
  if(order&&version){
   query.set('ged_commerce_order',order);
   query.set('ged_commerce_order_version',version);
   const offset=commerceOrderVersionOffset(uniqueValue(origin,'sourceOrderOffset'));
   if(offset)query.set('ged_commerce_order_offset',String(offset));
  }
 }
 return `${documentCataloguePath(orgId,document)}&${query}`;
}

export function commerceGeneratedCatalogueReturnHref(orgId:string,row:{id:string;module_key?:string|null;category?:string|null},query:Pick<URLSearchParams,'getAll'>) {
 const document=commerceRecordId(row.id);
 if(!orgId||!document||row.module_key!=='commerce'||row.category!=='lot6b_generated'||uniqueValue(query,'ged_origin')!=='commerce-costing'
   ||uniqueValue(query,'ged_document')!==document||uniqueValue(query,'ged_commerce_document')!==document)return null;
 const quote=commerceRecordId(uniqueValue(query,'ged_commerce_quote'));
 const costing=commerceRecordId(uniqueValue(query,'ged_commerce_costing'));
 if(!quote||!costing)return null;
 const orderValues=query.getAll('ged_commerce_order');
 const orderVersionValues=query.getAll('ged_commerce_order_version');
 const offsetValues=query.getAll('ged_commerce_order_offset');
 if(orderValues.length||orderVersionValues.length||offsetValues.length){
  if(orderValues.length!==1||orderVersionValues.length!==1||offsetValues.length>1)return null;
  const offset=commerceOrderVersionOffset(offsetValues[0]);
  if(offsetValues.length&&String(offset)!==offsetValues[0])return null;
  const href=commerceOrderQuoteHref(orgId,quote,orderValues[0],orderVersionValues[0],offset,costing);
  return href?`${href}&costingDocumentId=${document}`:null;
 }
 const target=new URLSearchParams({section:'documents',type:'quote',costingQuoteId:quote,costingVersionId:costing,costingDocumentId:document});
 return `/${encodeURIComponent(orgId)}/commerce/workflow?${target}`;
}

/** Use the protected quote read's generated-document projection, which spans all costing versions. */
export async function confirmCommerceGeneratedCatalogueReturn(orgId:string,href:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const base=`/${encodeURIComponent(orgId)}/commerce/workflow?`;
 if(!orgId||!href.startsWith(base))throw Error('COSTING_DOCUMENT_SOURCE_UNAVAILABLE');
 const params=new URLSearchParams(href.slice(base.length));
 const document=commerceRecordId(uniqueValue(params,'costingDocumentId'));
 const quote=commerceRecordId(uniqueValue(params,'costingQuoteId'));
 const version=commerceRecordId(uniqueValue(params,'costingVersionId'));
 if(!document||!quote||!version)throw Error('COSTING_DOCUMENT_SOURCE_UNAVAILABLE');
 const request=new URLSearchParams({module:'commerce',costingQuote:quote,offset:'0'});
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
 deadline.throwIfAborted();
 const response=await fetcher(`/api/organizations/${encodeURIComponent(orgId)}/business?${request}`,{signal:deadline,cache:'no-store',credentials:'same-origin'});
 if(!response.ok)throw Error('COSTING_DOCUMENT_SOURCE_UNAVAILABLE');
 const data=await response.json() as {quote?:{id?:string};generatedDocuments?:GeneratedDocument[]}|null;
 deadline.throwIfAborted();
 if(data?.quote?.id!==quote||!Array.isArray(data.generatedDocuments)||!costingGeneratedDocuments(data.generatedDocuments,version).some(row=>row.id===document)){
  throw Error('COSTING_DOCUMENT_SOURCE_UNAVAILABLE');
 }
 return href;
}

const fr={
 title:'Documents conservés dans le catalogue',empty:'Aucun document généré accessible pour cette version de chiffrage.',
 internal:'Interne',client:'Client',unknownDate:'Date indisponible',catalogue:'Ouvrir la fiche dans la GED',back:'Retour au chiffrage source',
 download:'Télécharger',
 kind:{TECHNICAL_SHEET:'Fiche technique PDF',CLIENT_PROPOSAL:'Proposition client PDF',PTF_CLIENT_PROPOSAL:'PTF PDF'},
 createPtf:'Générer la PTF PDF',unauthorized:'Le document n’est pas autorisé ou la session a expiré.',
 unavailable:'Le PDF demandé est indisponible.',createUnavailable:'La génération du PDF n’a pas été confirmée.',
};
const en:typeof fr={
 title:'Documents stored in the catalogue',empty:'No accessible generated document for this costing version.',
 internal:'Internal',client:'Client',unknownDate:'Date unavailable',catalogue:'Open the record in the document library',back:'Back to the source costing',
 download:'Download',
 kind:{TECHNICAL_SHEET:'Technical sheet PDF',CLIENT_PROPOSAL:'Client proposal PDF',PTF_CLIENT_PROPOSAL:'Technical and financial proposal PDF'},
 createPtf:'Generate the proposal PDF',unauthorized:'The document is unauthorized or the session has expired.',
 unavailable:'The requested PDF is unavailable.',createUnavailable:'PDF generation could not be confirmed.',
};
export const commerceGeneratedDocumentsCopy=(language:string)=>language==='EN'?en:fr;

export async function requestCommercialGeneratedPdf(options:{orgId:string;kind:CommercialGeneratedDocumentKind;documentId?:string;costingId?:string;ptfVersionId?:string;requestId?:string;language:string;signal?:AbortSignal},fetcher:typeof fetch=fetch) {
 const {orgId,kind,documentId,costingId,ptfVersionId,requestId,language,signal}=options;
 const copy=commerceGeneratedDocumentsCopy(language);
 const error=documentId?copy.unavailable:copy.createUnavailable;
 const endpoint=`/api/organizations/${encodeURIComponent(orgId)}/generated-documents`;
 const source=kind==='PTF_CLIENT_PROPOSAL'?{ptfVersionId}:{costingId};
 const reason=kind==='PTF_CLIENT_PROPOSAL'?'Génération PTF client depuis sa version approuvée':kind==='TECHNICAL_SHEET'?'Génération fiche technique interne':'Génération proposition client';
 const requestOptions:RequestInit=documentId?{cache:'no-store'}:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...source,kind,requestId,reason}),
 };
 if(signal)requestOptions.signal=signal;
 signal?.throwIfAborted();
 const response=await fetcher(documentId?`${endpoint}?documentId=${encodeURIComponent(documentId)}`:endpoint,requestOptions).catch(()=>{signal?.throwIfAborted();throw Error(error);});
 signal?.throwIfAborted();
 if(response.status===401||response.status===403)throw Error(copy.unauthorized);
 const returned=commerceRecordId(response.headers.get('X-Document-Id'));
 if(!response.ok||response.headers.get('Content-Type')?.split(';')[0]?.trim()!=='application/pdf'||!returned||(documentId&&returned!==commerceRecordId(documentId)))throw Error(error);
 const blob=await response.blob().catch(()=>{signal?.throwIfAborted();throw Error(error);});
 signal?.throwIfAborted();
 if(!blob.size)throw Error(error);
 return {blob,fileName:`p6one-${kind.toLowerCase()}-${returned}.pdf`};
}
