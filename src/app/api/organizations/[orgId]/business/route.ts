import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {validateBusinessCommand,businessErrors,businessCommandModules} from '@/lib/business/command';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {postMortemErrors} from '@/lib/business/opportunityPostMortem';
import {ptfOperations,ptfBusinessErrors,ptfClientErrors} from '@/lib/business/ptf';
import {avvOperations,avvErrors,validateAvvPayload,type AvvOperation} from '@/lib/business/avv';
import {commercialDocumentRegisterQuery,readCommercialDocumentRegister} from '@/lib/business/commercialDocumentRegister';
import {requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';
const headers={'Cache-Control':'private, no-store'};
async function context(orgId:string){const ctx=await getUiContext(orgId);const tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);if(!ctx||!tenant)throw new Error('TENANT_DENIED');return {ctx,tenant,db:await createClient()};}
function failure(message:string){if(message==='DOCUMENT_REGISTER_UNAVAILABLE')return NextResponse.json({error:message,message:'Le registre a changé pendant la recherche ou la source est indisponible. Relancez la lecture.'},{status:503,headers});const errors={...businessErrors,...ptfBusinessErrors,...ptfClientErrors,...avvErrors,...postMortemErrors};const code=Object.keys(errors).find(k=>message.includes(k));return NextResponse.json({error:code??'BACKEND_UNAVAILABLE',message:code?errors[code]:'Le service métier attendu n’est pas disponible. Aucun enregistrement n’a été confirmé.'},{status:code&&['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED'].includes(code)?403:code?400:503,headers});}
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  const {orgId}=await params;
  const {ctx,tenant,db}=await context(orgId);
  const searchParams=new URL(request.url).searchParams;
  const moduleKey=searchParams.get('module');
  const offset=Number(searchParams.get('offset')??0);
  if((moduleKey!=='commerce'&&moduleKey!=='projects')||!Number.isInteger(offset)||offset<0)throw Error('VALIDATION_ERROR');
  if(!ctx.allowedModules.includes(moduleKey))throw Error('ENTITLEMENT_DENIED');
  const quoteId=searchParams.get('costingQuote'),orderId=searchParams.get('orderDocument'),ptfQuoteId=searchParams.get('ptfQuote'),avvOpportunityId=searchParams.get('avvOpportunity');
  const ids=[quoteId,orderId,ptfQuoteId,avvOpportunityId];
  if(ids.filter(Boolean).length>1||ids.some(id=>id&&(moduleKey!=='commerce'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))))throw Error('VALIDATION_ERROR');
  const register=searchParams.get('documentRegister');
  if(register!==null){
   if((register!=='orders'&&register!=='quotes')||moduleKey!=='commerce'||ids.some(Boolean))throw Error('VALIDATION_ERROR');
   const filters=commercialDocumentRegisterQuery(searchParams,offset,register);
   const deadline=AbortSignal.timeout(12_000);
   const signal=AbortSignal.any([request.signal,deadline]);
   const page=await readCommercialDocumentRegister(async pageOffset=>{
    const {data,error}=await db.rpc('p6_business_read' as never,{p_tenant:tenant.id,p_module:moduleKey,p_offset:pageOffset} as never).abortSignal(signal);
    if(error)throw Error(error.message);
    return data;
   },filters,signal).catch(error=>{if(deadline.aborted)throw Error('DOCUMENT_REGISTER_UNAVAILABLE');throw error;});
   return NextResponse.json(page,{headers});
  }
  const r=avvOpportunityId?await db.rpc('p6_avv_detail' as never,{p_tenant:tenant.id,p_opportunity:avvOpportunityId} as never):ptfQuoteId?await db.rpc('p6_ptf_detail' as never,{p_tenant:tenant.id,p_quote:ptfQuoteId,p_offset:offset} as never):orderId?await db.rpc('p6_order_detail' as never,{p_tenant:tenant.id,p_order:orderId,p_offset:offset} as never):quoteId?await db.rpc('p6_costing_detail' as never,{p_tenant:tenant.id,p_quote:quoteId,p_offset:offset} as never):await db.rpc('p6_business_read' as never,{p_tenant:tenant.id,p_module:moduleKey,p_offset:offset} as never);
  if(r.error)throw Error(r.error.message);
  if(avvOpportunityId&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){
   let linkedProjectId:string|null=null;
   if(ctx.allowedModules.includes('projects')){
    const project=await db.from('project_projects').select('id').eq('organization_id',tenant.id)
     .eq('opportunity_id',avvOpportunityId).eq('source_type','opportunity').is('archived_at',null)
     .abortSignal(request.signal).maybeSingle();
    if(!project.error&&project.data){
     try{
      await requireOrganizationAccess({orgId:tenant.id,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:project.data.id},allowPlatformSuperadmin:false,requireMembership:true});
      linkedProjectId=project.data.id;
     }catch{/* The optional link must fail closed without blocking the authorized AVV dossier. */}
    }
   }
   return NextResponse.json({...r.data,linkedProjectId},{headers});
  }
  if(orderId&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){
   // The order RPC authorizes the read first. Expose only the exact canonical relation still visible under RLS.
   const source=await db.from('commercial_documents').select('opportunity_id').eq('organization_id',tenant.id)
    .eq('id',orderId).eq('document_type','order').abortSignal(request.signal).maybeSingle();
   return NextResponse.json({...r.data,sourceOpportunityId:source.error?null:source.data?.opportunity_id??null},{headers});
  }
  return NextResponse.json(r.data,{headers});
 }catch(e){return failure(e instanceof Error?e.message:'');}
}
export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{if(!sameOriginBusinessRequest(request))return NextResponse.json({error:'FORBIDDEN',message:'Origine de la demande non autorisée.'},{status:403,headers});if(Number(request.headers.get('content-length')??0)>100000)throw new Error('VALIDATION_ERROR');const {orgId}=await params;const {ctx,tenant,db}=await context(orgId);const b=validateBusinessCommand(await request.json());if(['CONFIGURE_NUMBERING','PUBLISH_GATE_TEMPLATE','CONFIGURE_MARGIN_POLICY'].includes(b.operation)){if(!ctx.canAdmin)throw new Error('ROLE_DENIED');}else if(!businessCommandModules(b.operation,b.payload).some(key=>ctx.allowedModules.includes(key)))throw new Error('ENTITLEMENT_DENIED');const isAvv=(avvOperations as readonly string[]).includes(b.operation);if(isAvv){if(!b.targetId)throw Error('VALIDATION_ERROR');validateAvvPayload(b.operation as AvvOperation,b.payload);}const rpc=isAvv?'p6_avv_command':(ptfOperations as readonly string[]).includes(b.operation)?'p6_ptf_command':'p6_business_command';const r=await db.rpc(rpc as never,{p_tenant:tenant.id,p_operation:b.operation,p_request:b.requestId,p_target:b.targetId,p_payload:b.payload,p_reason:b.reason} as never);if(r.error)throw new Error(r.error.message);return NextResponse.json({ok:true,result:r.data},{headers});}catch(e){return failure(e instanceof Error?e.message:'');}
}
