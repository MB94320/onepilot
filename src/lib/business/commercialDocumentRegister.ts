export const commercialDocumentPageSize = 50;
export const commercialDocumentSearchLimit = 120;
const readBatchSize = 4;

export type CommercialDocumentRow = {
 id:string; document_type:'quote'|'order'|'contract'; reference:string; title:string;
 third_party_id:string; opportunity_id:string|null; amount:number; issued_on:string; valid_until:string|null;
 status:string; client_accepted_at:string|null; canWrite:boolean; canAccept:boolean;
};
export type CommercialDocumentKind = 'all'|'quote'|'order'|'contract';
export type CommercialDocumentRegisterType = 'orders'|'quotes';
export type CommercialDocumentRegister = {documents:CommercialDocumentRow[];total:number};
type RegisterQuery = {register:CommercialDocumentRegisterType;kind:CommercialDocumentKind;search:string;offset:number};

export function commercialDocumentRegisterQuery(params:URLSearchParams,offset:number,register:CommercialDocumentRegisterType='orders'):RegisterQuery {
 const kind=params.get('documentKind')??(register==='quotes'?'quote':'all');
 const search=params.get('documentSearch')?.trim()??'';
 if((kind!=='all'&&kind!=='quote'&&kind!=='order'&&kind!=='contract')
   ||(register==='quotes')!==(kind==='quote')||search.length>commercialDocumentSearchLimit
   ||!Number.isSafeInteger(offset)||offset<0||offset%commercialDocumentPageSize!==0)throw Error('VALIDATION_ERROR');
 return {register,kind,search,offset};
}

export function matchesCommercialDocumentKind(row:CommercialDocumentRow,register:CommercialDocumentRegisterType,kind:CommercialDocumentKind) {
 return register==='quotes'?row.document_type==='quote':
  (row.document_type==='order'||row.document_type==='contract')&&(kind==='all'||row.document_type===kind);
}

const normalize = (value:string) => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('fr');

function documentPage(value:unknown,offset:number,expectedTotal?:number) {
 if(!value||typeof value!=='object'||!('documentsTotal' in value)||!('documents' in value))throw Error('DOCUMENT_REGISTER_UNAVAILABLE');
 const {documentsTotal:total,documents}=value;
 if(typeof total!=='number'||!Number.isSafeInteger(total)||total<0||(expectedTotal!==undefined&&total!==expectedTotal)
   ||!Array.isArray(documents)||documents.length!==Math.min(commercialDocumentPageSize,Math.max(0,total-offset)))throw Error('DOCUMENT_REGISTER_UNAVAILABLE');
 return {documents:documents as CommercialDocumentRow[],total};
}

/** All pages use the same guarded RPC and carry its per-document capabilities. */
export async function readCommercialDocumentRegister(read:(offset:number)=>Promise<unknown>,{register,kind,search,offset}:RegisterQuery,signal?:AbortSignal):Promise<CommercialDocumentRegister> {
 signal?.throwIfAborted();
 const first=documentPage(await read(0),0);
 const needle=normalize(search);
 const documents:CommercialDocumentRow[]=[];
 const seen=new Set<string>();
 let total=0;
 function include(page:CommercialDocumentRow[]) {
  for(const row of page){
   if(!row||typeof row.id!=='string'||seen.has(row.id)||typeof row.reference!=='string'||typeof row.title!=='string'
     ||typeof row.canWrite!=='boolean'||typeof row.canAccept!=='boolean')throw Error('DOCUMENT_REGISTER_UNAVAILABLE');
   seen.add(row.id);
   if(!matchesCommercialDocumentKind(row,register,kind))continue;
   if(needle&&!normalize(row.reference).includes(needle)&&!normalize(row.title).includes(needle))continue;
   if(total>=offset&&documents.length<commercialDocumentPageSize)documents.push(row);
   total++;
  }
 }
 include(first.documents);
 for(let start=commercialDocumentPageSize;start<first.total;start+=commercialDocumentPageSize*readBatchSize){
  signal?.throwIfAborted();
  const count=Math.min(readBatchSize,Math.ceil((first.total-start)/commercialDocumentPageSize));
  const pages=await Promise.all(Array.from({length:count},async(_,index)=>{
   const pageOffset=start+index*commercialDocumentPageSize;
   return documentPage(await read(pageOffset),pageOffset,first.total);
  }));
  pages.forEach(page=>include(page.documents));
 }
 signal?.throwIfAborted();
 return {documents,total};
}
