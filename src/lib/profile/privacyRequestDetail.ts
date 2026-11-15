import type {SupabaseClient} from '@supabase/supabase-js';
import type {Database} from '../supabase/database.types.ts';
import {selectedPrivacyRequest} from './privacyRequest.ts';
import {resourcePagedCollection} from '../hr/resourcePagedCollection.ts';

const privacyRequestFields='id,organization_id,user_id,request_type,status,reason,created_at,updated_at,handled_at';

export async function readPrivacyRequestHistory(client:SupabaseClient<Database>,tenantId:string,userId:string,signal:AbortSignal){
 if(!tenantId||!userId)throw Error('PRIVACY_SCOPE_UNAVAILABLE');
 try{
  const requests=await resourcePagedCollection((from,to)=>client.from('account_privacy_requests')
   .select(privacyRequestFields,{count:'exact'}).eq('organization_id',tenantId).eq('user_id',userId)
   .order('created_at',{ascending:false}).order('id').range(from,to).abortSignal(signal),
   row=>row.organization_id===tenantId&&row.user_id===userId?requestedPrivacyRequestId([row.id])??'':'');
  signal.throwIfAborted();
  return requests;
 }catch{
  signal.throwIfAborted();
  throw Error('PRIVACY_HISTORY_UNAVAILABLE');
 }
}

export function requestedPrivacyRequestId(values:readonly string[]){
 if(values.length!==1)return null;
 const id=values[0].toLowerCase();
 return selectedPrivacyRequest(id,[{id}])?.id??null;
}

export async function readPrivacyRequestSummary(client:SupabaseClient<Database>,tenantId:string,userId:string,requestId:string,signal:AbortSignal){
 const id=requestedPrivacyRequestId([requestId]),organizationId=requestedPrivacyRequestId([tenantId]);
 if(!id||!organizationId||!userId)return null;
 const {data,error}=await client.from('account_privacy_requests')
  .select('id,organization_id,user_id,request_type,status,created_at')
  .eq('organization_id',organizationId).eq('user_id',userId).eq('id',id).abortSignal(signal).maybeSingle();
 signal.throwIfAborted();
 if(error?.code==='42501')return null;
 if(error)throw Error('PRIVACY_DETAIL_UNAVAILABLE');
 if(data?.id!==id||data.organization_id!==organizationId||data.user_id!==userId)return null;
 return {id:data.id,organization_id:data.organization_id,request_type:data.request_type,status:data.status,created_at:data.created_at};
}

export const privacyRequestDetailKey=(tenantId:string|undefined,userId:string|undefined,requestId:string|null)=>
 ['account-privacy-detail',tenantId,userId,requestId] as const;

export async function readPrivacyRequestDetail(
 client:SupabaseClient<Database>,
 tenantId:string,
 userId:string,
 requestId:string,
 signal:AbortSignal,
){
 const id=requestedPrivacyRequestId([requestId]);
 if(!id||!tenantId||!userId)return null;
 const {data,error}=await client.from('account_privacy_requests').select(privacyRequestFields)
  .eq('organization_id',tenantId).eq('user_id',userId).eq('id',id)
  .abortSignal(signal).maybeSingle();
 signal.throwIfAborted();
 if(error?.code==='42501')return null;
 if(error)throw Error('PRIVACY_DETAIL_UNAVAILABLE');
 return data?.id===id&&data.organization_id===tenantId&&data.user_id===userId?data:null;
}
