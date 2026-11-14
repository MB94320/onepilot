import {commerceRecordId} from './commerceContinuity.ts';

export const orderVersionPageSize=10;
const maximumPages=50;
type VersionPage={order:{id:string};versionsTotal:number;versions:readonly {id:string;order_id:string}[]};

/** The URL offset is a hint. Every page is fetched through the same scoped order API. */
export async function readOrderVersionPage<T extends VersionPage>(orderId:string,requestedVersionId:string,preferredOffset:number,readPage:(offset:number)=>Promise<T>,signal:AbortSignal) {
 const requested=commerceRecordId(requestedVersionId);
 let count:number|undefined;
 const seen=new Set<string>();
 async function read(offset:number){
  signal.throwIfAborted();
  const page=await readPage(offset);
  signal.throwIfAborted();
  if(page.order.id!==orderId||!Number.isSafeInteger(page.versionsTotal)||page.versionsTotal<0||
     !Array.isArray(page.versions)||page.versions.length!==Math.min(orderVersionPageSize,Math.max(0,page.versionsTotal-offset)))throw Error('ORDER_VERSION_SOURCE_UNAVAILABLE');
  count??=page.versionsTotal;
  if(page.versionsTotal!==count)throw Error('ORDER_VERSION_SOURCE_UNAVAILABLE');
  for(const version of page.versions){
   if(version.order_id!==orderId||commerceRecordId(version.id)!==version.id||seen.has(version.id))throw Error('ORDER_VERSION_SOURCE_UNAVAILABLE');
   seen.add(version.id);
  }
  return page;
 }

 const first=await read(preferredOffset);
 if(!requested||first.versions.some(version=>version.id===requested))return {page:first,offset:preferredOffset};
 let checked=1;
 for(let offset=0;offset<first.versionsTotal&&checked<maximumPages;offset+=orderVersionPageSize){
  if(offset===preferredOffset)continue;
  const page=await read(offset);
  checked++;
  if(page.versions.some(version=>version.id===requested))return {page,offset};
 }
 return {page:first,offset:preferredOffset};
}
