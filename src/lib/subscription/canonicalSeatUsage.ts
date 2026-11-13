import type {SupabaseClient} from '@supabase/supabase-js';
export type CanonicalSeatUsage={state:'available';seatsLimit:number;seatsUsed:number;seatsReserved:number;seatsAvailable:number}|{state:'forbidden'|'unavailable'|'missing'};
export function hasCanonicalSeatMeasures(value:CanonicalSeatUsage|undefined):value is Extract<CanonicalSeatUsage,{state:'available'}> {return value?.state==='available';}
/** Existing security-invoker view, only with authority to read its complete
 * membership and invitation sources. Partial Reader RLS is never a tenant total. */
export async function fetchCanonicalSeatUsage(client:SupabaseClient,organizationId:string,planCode:string):Promise<CanonicalSeatUsage> {
 const rpc=client.rpc.bind(client) as unknown as (fn:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>;
 const authority=await rpc('has_organization_role',{target_organization_id:organizationId,allowed_roles:['owner','admin']});
 if(authority.error)return {state:'unavailable'};
 if(authority.data!==true)return {state:'forbidden'};
 const result=await client.from('canonical_tenant_seats').select('organization_id,plan_code,seats_limit,seats_used,seats_reserved,seats_available').eq('organization_id',organizationId).limit(2);
 if(result.error)return {state:'unavailable'};
 const rows=(result.data??[]) as Record<string,unknown>[];
 if(!rows.length)return {state:'missing'};
 if(rows.length!==1||rows[0].organization_id!==organizationId||rows[0].plan_code!==planCode)throw Error('TENANT_OR_SUBSCRIPTION_MISMATCH');
 const row=rows[0];
 const values=['seats_limit','seats_used','seats_reserved','seats_available'].map(key=>row[key]==null||row[key]===''?NaN:Number(row[key]));
 if(values.some(value=>!Number.isSafeInteger(value)||value<0))return {state:'unavailable'};
 return {state:'available',seatsLimit:values[0],seatsUsed:values[1],seatsReserved:values[2],seatsAvailable:values[3]};
}
