
import {NextResponse} from 'next/server';
import {pulseQuota,pulseRouteDecision} from '@/lib/business/pulseAdmission';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {pulseBoundedJson} from '@/lib/server/pulseProjectAnalysis';
import {pulseProviderCommand,pulseProviderConnection,pulseProviderMasterKey,pulseProviders,sealPulseProviderKey,type PulseProviderConnection} from '@/lib/server/pulseProviderConnections';

export const runtime='nodejs';
type Params={params:Promise<{orgId:string}>};
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
const failure=(status:number,error:string)=>response({error},status);
const micros=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;

function readiness(availability:string,connections:PulseProviderConnection[]=[],canManage=false,
 usage?:Record<string,unknown>,paid=false, estimate?:(connection:PulseProviderConnection)=>number|null) {
 const period=typeof usage?.period==='string'&&/^\d{4}-\d{2}$/.test(usage.period)?usage.period:new Date().toISOString().slice(0,7);
 const rows=Array.isArray(usage?.providers)?usage.providers as Record<string,unknown>[]:[];
 const route=(mode:'included'|'byok',connection?:PulseProviderConnection)=>{
  const metering=rows.find(row=>row.provider===connection?.provider);
  const consumed=micros(metering?.consumedMicros);
  const reserved=micros(metering?.reservedMicros);
  const disabled=connection?.status==='disabled'||metering?.status==='disabled';
  const connected=availability==='ready'&&connection?.status==='configured'&&!disabled;
  const quota=pulseQuota(period,connection&&connection.status!=='revoked'?connection.monthlyLimitCents:null,
   consumed===null||reserved===null?null:Math.ceil((consumed+reserved)/10_000));
  const estimatedCents=connection&&estimate?estimate(connection):null;
  return {quota,disabled,estimatedCents,consumedMicros:consumed,reservedMicros:reserved,inputTokens:micros(metering?.inputTokens),
   outputTokens:micros(metering?.outputTokens),state:pulseRouteDecision({mode,connected,quota,estimatedCents,
    approval:mode==='byok'&&paid,fallback:false,fallbackConsent:false})};
 };
 const events=Array.isArray(usage?.recent)?usage.recent.flatMap(value=>{
  if(!value||typeof value!=='object')return [];
  const {provider,model,status,createdAt,actualMicros,reservedMicros,inputTokens,outputTokens}=value as Record<string,unknown>;
  if(!pulseProviders.some(item=>item.id===provider)||typeof model!=='string'||
   typeof status!=='string'||!['reserved','settled','released','uncertain'].includes(status)||
   typeof createdAt!=='string'||!Number.isFinite(Date.parse(createdAt)))return [];
  return [{provider,model,status,createdAt,actualMicros:micros(actualMicros),reservedMicros:micros(reservedMicros),
   inputTokens:micros(inputTokens),outputTokens:micros(outputTokens)}];
 }).slice(0,30):[];
 return response({availability,events,inference:paid?'byok_budget_enabled':'budget_approval_required',canManage,
  usageAvailable:Boolean(usage),connections,providers:pulseProviders,
  routing:{included:route('included'),byok:pulseProviders.map(provider=>({provider:provider.id,
   ...route('byok',connections.find(connection=>connection.provider===provider.id))}))}});
}

async function authority({params}:Params){
 const {orgId}=await params;
 const context=await getUiContext(orgId);
 if(!context)throw Error('UNAUTHENTICATED');
 const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
 if(!tenant)throw Error('TENANT_DENIED');
 if(!context.canAdmin)throw Error('ORG_ADMIN_REQUIRED');
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 if(assurance.error)throw Error('PROVIDER_AUTH_UNAVAILABLE');
 if(assurance.data.currentLevel!=='aal2')throw Error('MFA_REQUIRED');
 return {tenant,db};
}

function authorityFailure(error:unknown) {
 const code=error instanceof Error?error.message:'';
 if(code==='UNAUTHENTICATED')return failure(401,code);
 if(code==='TENANT_DENIED'||code==='ORG_ADMIN_REQUIRED'||code==='MFA_REQUIRED')return failure(403,code);
 return failure(503,code==='PROVIDER_AUTH_UNAVAILABLE'?code:'PROVIDER_STORE_UNAVAILABLE');
}

export async function GET(_request:Request,params:Params) {
 try{
  const {tenant,db}=await authority(params);
  const result=await db.rpc('p6_pulse_provider_connections' as never,{p_tenant:tenant.id,p_action:'list'} as never);
  if(result.error){
   if(result.error.code==='42501')return failure(403,'PROVIDER_AUTHORITY_DENIED');
   return readiness('storage_unavailable');
  }
  if(!Array.isArray(result.data))return readiness('storage_unavailable');
  const connections=(result.data as unknown[]).map(pulseProviderConnection);
  if(connections.some(row=>row===null))return readiness('storage_unavailable');
  const canEncrypt=pulseProviderMasterKey()!==null;
  const {pulseUsageClient,pulsePaidByokEnabled}=await import('@/lib/server/pulseByokRuntime');
  const usage=await pulseUsageClient(tenant.id).then(call=>call('summary')).catch(()=>undefined);
  const {pulseByokCeiling,pulseByokPrice}=await import('@/lib/server/pulseByokProvider');
  return readiness(canEncrypt?'ready':'encryption_unavailable',connections as PulseProviderConnection[],canEncrypt,usage,pulsePaidByokEnabled(),connection=>{
   const price=pulseByokPrice(connection.provider,connection.model);
   return price?Math.ceil(pulseByokCeiling(price)/10_000):null;
  });
 }catch(error){return authorityFailure(error);}
}

export async function POST(request:Request,params:Params) {
 if(!sameOriginBusinessRequest(request))return failure(403,'ORIGIN_DENIED');
 try{
  const {tenant,db}=await authority(params);
  const command=await pulseBoundedJson(request.body,8192).then(pulseProviderCommand,()=>null);
  if(!command)return failure(400,'INVALID_REQUEST');
  if(command.action==='test'&&!command.consent)return failure(409,'BUDGET_APPROVAL_REQUIRED');
  if(command.action==='test'||command.action==='enable'||command.action==='disable'){
   const {executePulseByok,pulseUsageClient,pulseByokFailure}=await import('@/lib/server/pulseByokRuntime');
   try{
    const access=await db.rpc('p6_pulse_provider_connections' as never,{p_tenant:tenant.id,p_action:'list'} as never);
    if(access.error||!Array.isArray(access.data))return access.error?.code==='42501'?failure(403,'PROVIDER_AUTHORITY_DENIED'):failure(503,'PROVIDER_STORE_UNAVAILABLE');
    if(command.action==='test'){
     await executePulseByok(tenant.id,{provider:command.provider,question:'Confirm the supplied test fact and cite project.',language:'EN'},null);
     return response({status:'tested'});
    }
    const call=await pulseUsageClient(tenant.id);
    const state=await call(command.action,{p_provider:command.provider});
    return response({status:state.status});
   }catch(error){const detail=pulseByokFailure(error);return failure(detail.status,detail.code);}
  }
  const input:Record<string,unknown>={p_tenant:tenant.id,p_action:command.action,p_provider:command.provider};
  if(command.action==='save'){
   const key=pulseProviderMasterKey();
   if(!key)return failure(503,'PROVIDER_ENCRYPTION_UNAVAILABLE');
   input.p_model=command.model;
   input.p_account_label=command.accountLabel;
   input.p_monthly_limit_cents=command.monthlyLimitCents;
   input.p_envelope=command.apiKey?sealPulseProviderKey(key,tenant.id,command.provider,command.apiKey):null;
  }
  const result=await db.rpc('p6_pulse_provider_connections' as never,input as never);
  if(result.error){
   if(result.error.code==='42501')return failure(403,'PROVIDER_AUTHORITY_DENIED');
   if(result.error.code==='22023')return failure(400,'INVALID_REQUEST');
   if(result.error.code==='P0002')return failure(409,command.action==='save'?'API_KEY_REQUIRED':'PROVIDER_NOT_CONFIGURED');
   return failure(503,'PROVIDER_STORE_UNAVAILABLE');
  }
  const connection=pulseProviderConnection(result.data);
  if(!connection)return failure(503,'PROVIDER_STORE_UNAVAILABLE');
  return response({connection});
 }catch(error){return authorityFailure(error);}
}
