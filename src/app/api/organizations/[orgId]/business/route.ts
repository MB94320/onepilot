import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {validateBusinessCommand,businessErrors,businessCommandModules} from '@/lib/business/command';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {postMortemErrors} from '@/lib/business/opportunityPostMortem';
import {ptfOperations,ptfBusinessErrors,ptfClientErrors} from '@/lib/business/ptf';
import {avvOperations,avvErrors,validateAvvPayload,type AvvOperation} from '@/lib/business/avv';
import {commercialDocumentRegisterQuery,readCommercialDocumentRegister} from '@/lib/business/commercialDocumentRegister';
import {requireOrganizationAccess,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';
import {commerceCockpitDay,commerceRecordId,type CommercePartyOpportunity,type CommerceOpportunityDetail} from '@/lib/business/commerceContinuity';
import {commerceProbability,type CommercialOpportunityMetric} from '@/lib/business/commerceMetrics';
import {moneyCurrency} from '@/lib/business/money';
import {p6MeasuredNumber} from '@/lib/p6-ui/formatters';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {avvCommercialDocumentProjection} from '@/lib/business/avvCommercialDocuments';
import {avvStaffingForecast} from '@/lib/business/avvStaffingForecast';
import {exactDatedAvvStaffingNeed} from '@/lib/business/avvDatedStaffingNeed';
import {fetchOrderConsultation} from '@/lib/business/orderConsultation';
const headers={'Cache-Control':'private, no-store'};
const simulatingRole=(request:Request)=>request.headers.get('cookie')?.split(';').some(value=>value.trimStart().startsWith(ROLE_SIMULATION_COOKIE+'='));
async function context(orgId:string){const ctx=await getUiContext(orgId);const tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);if(!ctx||!tenant)throw new Error('TENANT_DENIED');return {ctx,tenant,db:await createClient()};}
async function readLinkedProject({db,tenant,ctx}:Awaited<ReturnType<typeof context>>,opportunityId:string,signal:AbortSignal){
 if(!ctx.allowedModules.includes('projects'))return null;
 const project=await db.from('project_projects').select('id').eq('organization_id',tenant.id)
  .eq('opportunity_id',opportunityId).eq('source_type','opportunity').is('archived_at',null)
  .abortSignal(signal).maybeSingle();
 if(project.error||!project.data)return null;
 try{
  await requireOrganizationAccess({orgId:tenant.id,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:project.data.id},allowPlatformSuperadmin:false,requireMembership:true});
  return project.data.id;
 }catch{return null;}
}
async function readOrderHandover({db,tenant,ctx}:Awaited<ReturnType<typeof context>>,orderId:string,opportunityId:string,signal:AbortSignal){
 if(!ctx.allowedModules.includes('projects'))return null;
 try{
  const project=await db.from('project_projects')
   .select('id,organization_id,snapshotOpportunityId:source_snapshot->>opportunity_id,handoverOrderId:source_snapshot->handover->>order_id,handoverVersionId:source_snapshot->handover->>order_version_id')
   .eq('organization_id',tenant.id).eq('opportunity_id',opportunityId).eq('source_type','opportunity')
   .eq('source_id',opportunityId).is('archived_at',null).abortSignal(signal).maybeSingle();
  if(project.error||!project.data||project.data.organization_id!==tenant.id||
     project.data.snapshotOpportunityId!==opportunityId||project.data.handoverOrderId!==orderId)return null;
  const id=commerceRecordId(project.data.id),versionId=commerceRecordId(project.data.handoverVersionId);
  if(!id||!versionId)return null;
  const access=await requireOrganizationAccess({orgId:tenant.id,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id}});
  if(access.organizationId!==tenant.id)return null;
  const decision=await db.rpc('p6one_authorize' as never,{
   p_organization_id:tenant.id,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:id,
  } as never).abortSignal(signal);
  return !signal.aborted&&!decision.error&&decision.data===true?{projectId:id,versionId}:null;
 }catch{return null;}
}
async function readAvvCommercialDocuments({db,tenant}:Awaited<ReturnType<typeof context>>,opportunityId:string,partyId:string,requestSignal:AbortSignal){
 const signal=AbortSignal.any([requestSignal,AbortSignal.timeout(12_000)]);
 try{
  const rows=await resourcePagedCollection((from,to)=>db.from('commercial_documents')
   .select('id,organization_id,opportunity_id,third_party_id,document_type,reference,title,status',{count:'exact'})
   .eq('organization_id',tenant.id).eq('opportunity_id',opportunityId).eq('third_party_id',partyId)
   .in('document_type',['quote','order']).neq('status','ARCHIVED').order('id').range(from,to).abortSignal(signal),row=>row.id,100,1000);
  signal.throwIfAborted();
  const documents=avvCommercialDocumentProjection(rows,tenant.id,opportunityId,partyId);
  return documents?{tenant:tenant.id,opportunity:opportunityId,documents}:null;
 }catch{return null;}
}
function failure(message:string){if(message==='DOCUMENT_REGISTER_UNAVAILABLE')return NextResponse.json({error:message,message:'Le registre a changé pendant la recherche ou la source est indisponible. Relancez la lecture.'},{status:503,headers});const errors={...businessErrors,...ptfBusinessErrors,...ptfClientErrors,...avvErrors,...postMortemErrors};const code=Object.keys(errors).find(k=>message.includes(k));return NextResponse.json({error:code??'BACKEND_UNAVAILABLE',message:code?errors[code]:'Le service métier attendu n’est pas disponible. Aucun enregistrement n’a été confirmé.'},{status:code&&['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED','DELIVERY_SIMPLE_NOT_ALLOWED','DELIVERY_SIMPLE_INTERNAL_ONLY'].includes(code)?403:code==='NUMBERING_LIMIT_REACHED'?409:code==='NUMBERING_BACKEND_NOT_READY'?503:code?400:503,headers});}
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  const {orgId}=await params;
  const scope=await context(orgId),{ctx,tenant,db}=scope;
  const searchParams=new URL(request.url).searchParams;
  const moduleKey=searchParams.get('module');
  const offset=Number(searchParams.get('offset')??0);
  if((moduleKey!=='commerce'&&moduleKey!=='projects')||!Number.isInteger(offset)||offset<0)throw Error('VALIDATION_ERROR');
  if(searchParams.has('avvStaffingNeed')){
   const opportunityId=commerceRecordId(searchParams.get('avvOpportunity'));
   const needId=commerceRecordId(searchParams.get('avvStaffingNeed'));
   const keys=['module','avvOpportunity','avvStaffingNeed'];
   if(moduleKey!=='commerce'||!opportunityId||!needId||
    keys.some(key=>searchParams.getAll(key).length!==1)||[...searchParams.keys()].some(key=>!keys.includes(key)))
    throw Error('VALIDATION_ERROR');
   if(simulatingRole(request)||!ctx.allowedModules.includes('commerce')||!ctx.allowedModules.includes('resources'))
    throw Error('GRANT_DENIED');
   const signal=AbortSignal.any([request.signal,AbortSignal.timeout(12_000)]);
   const [assurance,resources,commerce]=await Promise.all([
    db.auth.mfa.getAuthenticatorAssuranceLevel(),
    db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'resources',p_permission_key:'READ'} as never).abortSignal(signal),
    db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'READ'} as never).abortSignal(signal),
   ]);
   if(assurance.error||resources.error||commerce.error)throw Error('BACKEND_UNAVAILABLE');
   if(assurance.data?.currentLevel!=='aal2'||resources.data!==true||commerce.data!==true)throw Error('GRANT_DENIED');
   // The exact AVV read also checks object-level authority before returning any need.
   const detail=await db.rpc('p6_avv_detail' as never,{p_tenant:tenant.id,p_opportunity:opportunityId} as never).abortSignal(signal);
   if(detail.error)throw Error(detail.error.message);
   const dossier=detail.data as {
    opportunity?:{id?:unknown};needs?:unknown;
    staffingProvenance?:{hasNonCancelledOrder?:unknown;hasTransferredProject?:unknown};
   }|null;
   if(dossier?.opportunity?.id!==opportunityId)throw Error('GRANT_DENIED');
   // The exact dossier attests both exclusions, including rows hidden by direct table RLS.
   const provenance=dossier.staffingProvenance;
   if(!provenance||Object.keys(provenance).length!==2||typeof provenance.hasNonCancelledOrder!=='boolean'||
    typeof provenance.hasTransferredProject!=='boolean')throw Error('BACKEND_UNAVAILABLE');
   if(provenance.hasNonCancelledOrder||provenance.hasTransferredProject)
    return NextResponse.json({opportunityId,needId,need:null},{headers});
   const opportunity=await db.from('commercial_opportunities').select('id,status,stage,commercial_outcome,probability_percent')
    .eq('organization_id',tenant.id).eq('id',opportunityId).abortSignal(signal).maybeSingle();
   if(opportunity.error||!opportunity.data)throw Error('BACKEND_UNAVAILABLE');
   const source=avvStaffingForecast({opportunityId,opportunity:opportunity.data,needs:dossier.needs,
    linkedProjectId:null,documents:[]});
   return NextResponse.json({opportunityId,needId,need:exactDatedAvvStaffingNeed(dossier.needs,source,needId)},{headers});
  }
  if(searchParams.has('orderProjection')){
   const orderIds=searchParams.getAll('orderDocument');
   if(moduleKey!=='commerce'||offset!==0||orderIds.length!==1||!commerceRecordId(orderIds[0])
    ||searchParams.getAll('orderProjection').length!==1||searchParams.get('orderProjection')!=='consultation'
    ||searchParams.getAll('module').length!==1||searchParams.getAll('offset').length>1
    ||[...searchParams.keys()].some(key=>!['module','orderDocument','orderProjection','offset'].includes(key)))throw Error('VALIDATION_ERROR');
   if(simulatingRole(request))throw Error('GRANT_DENIED');
   const consultation=await fetchOrderConsultation(args=>db.rpc('p6_order_detail' as never,args as never),tenant.id,orderIds[0]);
   if(consultation.status===403)throw Error('GRANT_DENIED');
   if(consultation.status!==200)throw Error('BACKEND_UNAVAILABLE');
   return NextResponse.json(consultation.data,{headers});
  }
  if(!ctx.allowedModules.includes(moduleKey))throw Error('ENTITLEMENT_DENIED');
  const simpleDelivery=searchParams.getAll('simpleDelivery');
  if(simpleDelivery.length){
   const deliveryId=simpleDelivery.length===1?commerceRecordId(simpleDelivery[0]):null;
   if(moduleKey!=='projects'||!deliveryId)throw Error('VALIDATION_ERROR');
   if(simulatingRole(request))return NextResponse.json({producerId:null},{headers});
   const result=await db.rpc('p6_simple_delivery_owner' as never,{p_tenant:tenant.id,p_deliverable:deliveryId} as never);
   if(result.error)throw Error('BACKEND_UNAVAILABLE');
   return NextResponse.json({producerId:commerceRecordId(typeof result.data==='string'?result.data:null)},{headers});
  }
  const quoteId=searchParams.get('costingQuote'),orderId=searchParams.get('orderDocument'),ptfQuoteId=searchParams.get('ptfQuote'),avvOpportunityId=searchParams.get('avvOpportunity');
  const avvDocuments=searchParams.getAll('avvDocuments');
  if(avvDocuments.length&&(avvDocuments.length!==1||avvDocuments[0]!=='1'||searchParams.getAll('avvOpportunity').length!==1||!avvOpportunityId))throw Error('VALIDATION_ERROR');
  if(searchParams.getAll('orderDocument').length>1)throw Error('VALIDATION_ERROR');
  const partyParam=searchParams.get('partyOpportunities'),partyId=commerceRecordId(partyParam);
  const detailParam=searchParams.get('opportunityDetail'),opportunityDetailId=commerceRecordId(detailParam);
  const ids=[quoteId,orderId,ptfQuoteId,avvOpportunityId,partyId,opportunityDetailId];
  if((partyParam!==null&&!partyId)||(detailParam!==null&&!opportunityDetailId)||ids.filter(Boolean).length>1||ids.some(id=>id&&(moduleKey!=='commerce'||!commerceRecordId(id))))throw Error('VALIDATION_ERROR');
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
  if(partyId||opportunityDetailId){
   const signal=AbortSignal.any([request.signal,AbortSignal.timeout(12_000)]);
   const {data:allowed,error:authorityError}=await db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'READ'} as never).abortSignal(signal);
   if(authorityError||typeof allowed!=='boolean')throw Error('BACKEND_UNAVAILABLE');
   if(!allowed)throw Error('GRANT_DENIED');
   if(opportunityDetailId){
    const result=await db.from('commercial_opportunities').select('id,code,title,description,third_party_id,estimated_revenue,currency,probability_percent,target_date').eq('organization_id',tenant.id).eq('id',opportunityDetailId).neq('status','ARCHIVED').abortSignal(signal).maybeSingle();
    if(result.error)throw Error('BACKEND_UNAVAILABLE');
    const row=result.data as unknown as (Pick<CommercialOpportunityMetric,'id'|'title'|'third_party_id'|'estimated_revenue'|'currency'|'probability_percent'|'target_date'>&{code:string;description:string|null})|null;
    if(!row)throw Error('TENANT_DENIED');
    const linkedPartyId=commerceRecordId(row.third_party_id);
    const [party,linkedProjectId]=await Promise.all([
     linkedPartyId?db.from('external_organizations').select('id').eq('organization_id',tenant.id).eq('id',linkedPartyId).neq('status','ARCHIVED').abortSignal(signal).maybeSingle():null,
     readLinkedProject(scope,opportunityDetailId,signal),
    ]);
    const currency=row.currency?.trim().toUpperCase();
    const estimated=p6MeasuredNumber(row.estimated_revenue);
    const detail:CommerceOpportunityDetail={
     id:row.id,code:row.code,title:row.title,description:row.description,
     linkedPartyId:party&&!party.error?party.data?.id??null:null,linkedProjectId,
     estimatedRevenue:estimated!==null&&estimated>=0?estimated:null,
     currency:moneyCurrency(row.currency?.trim().toUpperCase()),
     probability:commerceProbability(row.probability_percent),
     targetDate:commerceCockpitDay(row.target_date)||null,
    };
    return NextResponse.json(detail,{headers});
   }
   const party=await db.from('external_organizations').select('id').eq('organization_id',tenant.id).eq('id',partyId).neq('status','ARCHIVED').abortSignal(signal).maybeSingle();
   if(party.error)throw Error('BACKEND_UNAVAILABLE');
   if(!party.data)throw Error('TENANT_DENIED');
   const rows=await resourcePagedCollection<CommercePartyOpportunity>(async(from,to)=>{
    signal.throwIfAborted();
    const result=await db.from('commercial_opportunities').select('id,code,title',{count:'exact'}).eq('organization_id',tenant.id).eq('third_party_id',partyId).neq('status','ARCHIVED').order('id').range(from,to).abortSignal(signal);
    return {...result,data:result.data as unknown as CommercePartyOpportunity[]|null};
   },row=>row.id);
   return NextResponse.json({rows:rows.sort((a,b)=>a.code.localeCompare(b.code))},{headers});
  }
  const r=avvOpportunityId?await db.rpc('p6_avv_detail' as never,{p_tenant:tenant.id,p_opportunity:avvOpportunityId} as never):ptfQuoteId?await db.rpc('p6_ptf_detail' as never,{p_tenant:tenant.id,p_quote:ptfQuoteId,p_offset:offset} as never):orderId?await db.rpc('p6_order_detail' as never,{p_tenant:tenant.id,p_order:orderId,p_offset:offset} as never):quoteId?await db.rpc('p6_costing_detail' as never,{p_tenant:tenant.id,p_quote:quoteId,p_offset:offset} as never):await db.rpc('p6_business_read' as never,{p_tenant:tenant.id,p_module:moduleKey,p_offset:offset} as never);
  if(r.error)throw Error(r.error.message);
  if(avvOpportunityId&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){
   const includeDocuments=avvDocuments.length===1;
   const opportunityId=commerceRecordId(avvOpportunityId);
   if(includeDocuments&&(!opportunityId||!('opportunity' in r.data)||!r.data.opportunity||typeof r.data.opportunity!=='object'||
      !('id' in r.data.opportunity)||r.data.opportunity.id!==opportunityId))throw Error('BACKEND_UNAVAILABLE');
   const linkedProjectId=await readLinkedProject(scope,avvOpportunityId,request.signal);
   const opportunity=await db.from('commercial_opportunities')
    .select(includeDocuments?'id,third_party_id,status,stage,commercial_outcome,probability_percent':'third_party_id')
    .eq('organization_id',tenant.id).eq('id',avvOpportunityId).abortSignal(request.signal).maybeSingle();
   const partyId=opportunity.error?null:commerceRecordId((opportunity.data as unknown as {third_party_id?:unknown}|null)?.third_party_id);
   const party=partyId?await db.from('external_organizations').select('id').eq('organization_id',tenant.id).eq('id',partyId).neq('status','ARCHIVED').abortSignal(request.signal).maybeSingle():null;
   const commercialSource=includeDocuments&&partyId&&opportunityId?await readAvvCommercialDocuments(scope,opportunityId,partyId,request.signal):null;
   const staffingForecast=includeDocuments&&opportunityId?avvStaffingForecast({
    opportunityId,opportunity:opportunity.error?null:opportunity.data,
    needs:'needs' in r.data?r.data.needs:null,linkedProjectId,documents:commercialSource?.documents??null,
   }):undefined;
   return NextResponse.json({...r.data,linkedProjectId,linkedPartyId:party&&!party.error?party.data?.id??null:null,
    ...(includeDocuments?{commercialSource,staffingForecast}:{})},{headers});
  }
  if(orderId&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){
   // Reuse the source authorized by the order detail, then authorize the project independently.
   const scopedOrder=commerceRecordId(orderId);
   const order='order' in r.data?r.data.order:null;
   if(!scopedOrder||!order||typeof order!=='object'||!('id' in order)||order.id!==scopedOrder||
      !('organization_id' in order)||order.organization_id!==tenant.id)throw Error('BACKEND_UNAVAILABLE');
   const sourceOpportunityId='opportunity_id' in order?commerceRecordId(order.opportunity_id):null;
   const handover=sourceOpportunityId?await readOrderHandover(scope,scopedOrder,sourceOpportunityId,request.signal):null;
   return NextResponse.json({...r.data,sourceOpportunityId,handover},{headers});
  }
  return NextResponse.json(r.data,{headers});
 }catch(e){return failure(e instanceof Error?e.message:'');}
}
export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{if(!sameOriginBusinessRequest(request))return NextResponse.json({error:'FORBIDDEN',message:'Origine de la demande non autorisée.'},{status:403,headers});if(Number(request.headers.get('content-length')??0)>100000)throw new Error('VALIDATION_ERROR');const {orgId}=await params;const {ctx,tenant,db}=await context(orgId);const b=validateBusinessCommand(await request.json());if(['CONFIGURE_NUMBERING','PUBLISH_GATE_TEMPLATE','CONFIGURE_MARGIN_POLICY'].includes(b.operation)){if(!ctx.canAdmin)throw new Error('ROLE_DENIED');}else if(!businessCommandModules(b.operation,b.payload).some(key=>ctx.allowedModules.includes(key)))throw new Error('ENTITLEMENT_DENIED');
 if(b.operation==='DELIVERY_POLICY'){
  const {segregated,requiredLevels}=b.payload;
  if(!Array.isArray(requiredLevels)||(segregated!==undefined&&typeof segregated!=='boolean'))throw Error('VALIDATION_ERROR');
  if(segregated===false){
   if(simulatingRole(request))throw Error('GRANT_DENIED');
   if(!b.targetId||requiredLevels.length!==1||requiredLevels[0]!=='SELF_CHECK')throw Error('VALIDATION_ERROR');
   // The database command enforces owner eligibility, even on idempotent replays.
   const capability=await db.rpc('p6_simple_delivery_owner' as never,{p_tenant:tenant.id,p_deliverable:b.targetId} as never);
   if(capability.error)throw Error('BACKEND_UNAVAILABLE');
  }else if(!requiredLevels.includes('SELF_CHECK')||!requiredLevels.includes('CROSS_CHECK'))throw Error('VALIDATION_ERROR');
 }
 const isAvv=(avvOperations as readonly string[]).includes(b.operation);if(isAvv){if(!b.targetId)throw Error('VALIDATION_ERROR');validateAvvPayload(b.operation as AvvOperation,b.payload);}const rpc=isAvv?'p6_avv_command':(ptfOperations as readonly string[]).includes(b.operation)?'p6_ptf_command':'p6_business_command';const r=await db.rpc(rpc as never,{p_tenant:tenant.id,p_operation:b.operation,p_request:b.requestId,p_target:b.targetId,p_payload:b.payload,p_reason:b.reason} as never);if(r.error)throw new Error(r.error.message);return NextResponse.json({ok:true,result:r.data},{headers});}catch(e){return failure(e instanceof Error?e.message:'');}
}
