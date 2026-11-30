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
function readiness(availability:string,connections:PulseProviderConnection[]=[],canManage=false) {
 const period=new Date().toISOString().slice(0,7);
 // This release has no authorized usage ledger or provider dispatch.
 const route=(mode:'included'|'byok',connection?:PulseProviderConnection)=>{
  const connected=availability==='ready'&&connection?.status==='configured';
  const quota=pulseQuota(period,connection?.status==='configured'?connection.monthlyLimitCents:null,null);
  return {quota,state:pulseRouteDecision({mode,connected,quota,estimatedCents:null,approval:false,
   fallback:false,fallbackConsent:false})};
 };
 return response({availability,inference:'budget_approval_required',canManage,connections,providers:pulseProviders,
  routing:{included:route('included'),byok:pulseProviders.map(provider=>({provider:provider.id,
   ...route('byok',connections.find(connection=>connection.provider===provider.id))}))}});
}

async function authority({params}:Params){
 const {orgId}=await params;
 const context=await getUiContext(orgId);
 if(!context)throw Error('UNAUTHENTICATED');
 const tenant=context.tenants.find(row=>row.id===orgId||row.slug===orgId);
 if(!tenant||!context.canAdmin)throw Error('TENANT_DENIED');
 const db=await createClient();
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 if(assurance.error||assurance.data.currentLevel!=='aal2')throw Error('MFA_REQUIRED');
 return {tenant,db};
}

function authorityFailure(error:unknown) {
 const code=error instanceof Error?error.message:'';
 if(code==='UNAUTHENTICATED')return failure(401,code);
 if(code==='TENANT_DENIED'||code==='MFA_REQUIRED')return failure(403,code);
 return failure(503,'PROVIDER_STORE_UNAVAILABLE');
}

export async function GET(_request:Request,params:Params) {
 try{
  const {tenant,db}=await authority(params);
  const result=await db.rpc('p6_pulse_provider_connections' as never,{p_tenant:tenant.id,p_action:'list'} as never);
  if(result.error){
   if(result.error.code==='42501')return failure(403,'TENANT_DENIED');
   return readiness('storage_unavailable');
  }
  if(!Array.isArray(result.data))return readiness('storage_unavailable');
  const connections=(result.data as unknown[]).map(pulseProviderConnection);
  if(connections.some(row=>row===null))return readiness('storage_unavailable');
  const canEncrypt=pulseProviderMasterKey()!==null;
  return readiness(canEncrypt?'ready':'encryption_unavailable',connections as PulseProviderConnection[],canEncrypt);
 }catch(error){return authorityFailure(error);}
}

export async function POST(request:Request,params:Params) {
 if(!sameOriginBusinessRequest(request))return failure(403,'ORIGIN_DENIED');
 try{
  const {tenant,db}=await authority(params);
  const command=await pulseBoundedJson(request.body,8192).then(pulseProviderCommand,()=>null);
  if(!command)return failure(400,'INVALID_REQUEST');
  // Connectivity tests never touch a provider until the same approval gate as inference is enabled.
  if(command.action==='test')return failure(409,'BUDGET_APPROVAL_REQUIRED');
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
   if(result.error.code==='42501')return failure(403,'TENANT_DENIED');
   if(result.error.code==='22023')return failure(400,'INVALID_REQUEST');
   if(result.error.code==='P0002')return failure(409,command.action==='save'?'API_KEY_REQUIRED':'PROVIDER_NOT_CONFIGURED');
   return failure(503,'PROVIDER_STORE_UNAVAILABLE');
  }
  const connection=pulseProviderConnection(result.data);
  if(!connection)return failure(503,'PROVIDER_STORE_UNAVAILABLE');
  return response({connection});
 }catch(error){return authorityFailure(error);}
}
