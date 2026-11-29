import {readCompatibleCommerceCockpit,commerceCockpitColumns,commerceReadCoverage} from './commerceReadCompatibility.ts';
import {resolveScopedOpportunitySource} from './commerceScopedReporting.ts';
import type {CommercialOpportunityMetric} from './commerceMetrics.ts';
type Context={tenants:readonly {id:string;slug:string|null}[];allowedModules:readonly string[]}|null;
type ReadInput={organizationId:string;columns:string;excludeStatus:'ARCHIVED';order:'created_at';limit:500};
type Result={data:CommercialOpportunityMetric[]|null;error:{code?:string;message:string}|null;count:number|null};
/** Server adapters supply the normal verified session context and an RLS client.
 * No Founder shortcut, no cached authorization and no caller-selected tenant ID. */
export async function readAuthorizedCommerceReporting(reference:string,deps:{context:(reference:string)=>Promise<Context>;read:(input:ReadInput)=>PromiseLike<Result>;readProjection?:(organizationId:string)=>PromiseLike<{data:unknown;error:unknown}>}){
 const context=await deps.context(reference);
 if(!context)throw Error('AUTH_REQUIRED');
 const tenant=context.tenants.find(t=>t.id===reference||t.slug===reference);
 if(!tenant||!context.allowedModules.includes('commerce'))throw Error('COMMERCE_READ_DENIED');
 const direct=await readCompatibleCommerceCockpit(input=>deps.read({organizationId:tenant.id,columns:input,excludeStatus:'ARCHIVED',order:'created_at',limit:500}),commerceCockpitColumns);
 const result=deps.readProjection?await resolveScopedOpportunitySource(tenant.id,direct,()=>deps.readProjection!(tenant.id)):direct; const coverage=commerceReadCoverage(result);
 if(coverage==='unavailable'||result.count===null||result.data===null)throw Error('COMMERCE_SOURCE_UNAVAILABLE');
 return {organizationId:tenant.id,rows:result.data,count:result.count,truncated:coverage==='partial',readModel:result.readModel};
}
