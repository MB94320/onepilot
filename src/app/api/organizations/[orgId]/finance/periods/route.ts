import {NextResponse} from 'next/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {financeAuthoritySubmodules,financeReadAuthority} from '@/lib/finance/authorization';
import {executeFinancePeriodCommand,FinancePeriodCommandError,financeUsesPeriodRpc,throwFinancePeriodConflict} from '@/lib/finance/periodCommandServer';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {normalizeDocumentIdentifier} from '@/lib/business/documentReferences';
import {pulseBoundedJson} from '@/lib/server/pulseProjectAnalysis';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import type {TablesInsert,TablesUpdate} from '@/lib/supabase/database.types';
import {cookies} from 'next/headers';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const failure=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const periodCommandProjection=[
 'updated_at','forecast_to_complete','baseline_budget','production_amount','actual_cost','purchase_amount','expense_amount',
 'forecast_production_amount','forecast_cost_amount','invoiced_amount','collected_amount','forecast_invoice_amount',
 'invoice_reference','collection_owner_name','dispute_reason','comment','invoice_date','invoice_due_date',
 'next_reminder_date','forecast_collection_date','payment_terms_days','collection_status',
].join(',');

const derivedCreateFields=new Set(['organization_id','project_id','period_start','period_end','earned_value']);

type PeriodRpcRequest={
 p_organization_id:string;
 p_project_id:string;
 p_operation:'create'|'update';
 p_period_start:string;
 p_values:Record<string,unknown>;
 p_record_id?:string;
 p_expected_updated_at?:string;
};

async function savePeriod(db:Awaited<ReturnType<typeof createClient>>,command:PeriodRpcRequest){
 const {data,error}=await db.rpc('p6_finance_period_command' as never,command as never);
 if(error?.code==='42501')throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
 if(error?.code==='P0002')throw new FinancePeriodCommandError('FINANCE_PERIOD_NOT_FOUND',404);
 throwFinancePeriodConflict(error);
 if(error?.code==='23505')throw new FinancePeriodCommandError('FINANCE_PERIOD_DUPLICATE',409);
 if(error?.code==='22023'){
  const known=/^FINANCE_PERIOD_(?:(?:INVALID|CLOSURE|INTEGRITY)_[A-Z_]+|ETC_REQUIRED)$/.test(error.message);
  throw new FinancePeriodCommandError(known?error.message:'FINANCE_PERIOD_INVALID_REQUEST',400);
 }
 if(error||!data||typeof data!=='object'||Array.isArray(data))throw new FinancePeriodCommandError('FINANCE_PERIOD_SAVE_UNCONFIRMED',503);
 const receipt=data as {id?:unknown;updatedAt?:unknown};
 if(typeof receipt.id!=='string'||typeof receipt.updatedAt!=='string'||!Number.isFinite(Date.parse(receipt.updatedAt))
   ||(command.p_record_id&&receipt.id!==command.p_record_id)){
  throw new FinancePeriodCommandError('FINANCE_PERIOD_SAVE_UNCONFIRMED',503);
 }
 return {id:receipt.id,updatedAt:receipt.updatedAt};
}

/** Finance reference projection. The GED route still authorizes the exact version and file. */
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const search=new URL(request.url).searchParams;
 const ids=search.getAll('invoiceDocumentPeriod');
 const periodId=ids.length===1?normalizeDocumentIdentifier(ids[0]):null;
 if(!periodId)return failure('FINANCE_PERIOD_INVALID_REQUEST',400);
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  const {organizationId}=await financeReadAuthority(orgId,async()=>context);
  await documentReadAuthority(orgId,async()=>context);
  await requireOrganizationAccess({orgId:organizationId,module:'finance',submodule:financeAuthoritySubmodules.cash,
   action:'view',authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true});
  const db=await createClient();
  const period=await db.from('project_financial_periods').select('invoice_reference,invoiced_amount').eq('id',periodId)
   .eq('organization_id',organizationId).is('archived_at',null).maybeSingle();
  if(period.error)throw period.error;
  if(!period.data?.invoice_reference||!(Number(period.data.invoiced_amount)>0))return failure('FINANCE_PERIOD_NOT_FOUND',404);
  const documents=await db.from('platform_document_catalog').select('id,code,title,version,status')
   .eq('organization_id',organizationId).eq('module_key','finance').eq('source_reference',periodId).is('archived_at',null)
   .order('code').order('id').limit(26);
  if(documents.error||!documents.data||documents.data.length>25)return failure('FINANCE_DOCUMENT_LINK_UNAVAILABLE',503);
  const approval = process.env.P6ONE_INVOICE_APPROVAL_ENABLED==='1'
    ? await db.rpc('p6one_authorize' as never,{p_organization_id:organizationId,p_module_key:'documents',p_permission_key:'APPROVE'} as never)
    : null;
  return NextResponse.json({documents:documents.data,canApprove:approval?.data===true&&!approval.error},{headers});
 }catch(error){
  if(error instanceof OrganizationAuthorizationError)return failure('FINANCE_DOCUMENT_LINK_DENIED',error.status===404?403:error.status);
  const code=error instanceof Error?error.message:'';
  if(code==='AUTH_REQUIRED')return failure(code,401);
  if(['FINANCE_READ_DENIED','DOCUMENT_READ_DENIED','TENANT_DENIED'].includes(code))return failure(code,403);
  return failure('FINANCE_DOCUMENT_LINK_UNAVAILABLE',503);
 }
}

export async function PATCH(request:Request,{params}:{params:Promise<{orgId:string}>}){
 if(process.env.P6ONE_INVOICE_APPROVAL_ENABLED!=='1')return failure('INVOICE_APPROVAL_UNAVAILABLE',404);
 if(!sameOriginBusinessRequest(request)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return failure('INVOICE_APPROVAL_DENIED',403);
 const payload=await pulseBoundedJson(request.body,4096).catch(()=>null);
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return failure('INVOICE_APPROVAL_INVALID_REQUEST',400);
 const input=payload as Record<string,unknown>;
 const periodId=normalizeDocumentIdentifier(input.periodId);
 const documentId=normalizeDocumentIdentifier(input.documentId);
 const versionId=normalizeDocumentIdentifier(input.versionId);
 if(!periodId||!documentId||!versionId)return failure('INVOICE_APPROVAL_INVALID_REQUEST',400);
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  const {organizationId}=await financeReadAuthority(orgId,async()=>context);
  await documentReadAuthority(orgId,async()=>context);
  await requireOrganizationAccess({orgId:organizationId,module:'finance',submodule:financeAuthoritySubmodules.cash,
   action:'view',authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true});
  const db=await createClient();
  const result=await db.rpc('p6_approve_invoice_document' as never,{
   p_tenant:organizationId,p_document:documentId,p_version:versionId,p_period:periodId,
  } as never);
  if(result.error?.code==='42501')return failure('INVOICE_APPROVAL_DENIED',403);
  if(result.error?.code==='PT404')return failure('INVOICE_DOCUMENT_NOT_FOUND',404);
  if(result.error?.code==='PT409'||result.error?.code==='40001')return failure('INVOICE_APPROVAL_CONFLICT',409);
  const receipt=result.data as unknown as {documentId?:unknown;versionId?:unknown;status?:unknown;auditId?:unknown}|null;
  if(result.error||receipt?.documentId!==documentId||receipt.versionId!==versionId||
    receipt.status!=='approved'||typeof receipt.auditId!=='number'||!Number.isSafeInteger(receipt.auditId))
   return failure('INVOICE_APPROVAL_UNCONFIRMED',503);
  return NextResponse.json(receipt,{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  if(code==='AUTH_REQUIRED')return failure(code,401);
  if(['FINANCE_READ_DENIED','DOCUMENT_READ_DENIED','TENANT_DENIED'].includes(code)
    ||error instanceof OrganizationAuthorizationError&&[403,404].includes(error.status))return failure('INVOICE_APPROVAL_DENIED',403);
  return failure('INVOICE_APPROVAL_UNCONFIRMED',503);
 }
}

export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  if(!sameOriginBusinessRequest(request))return failure('ORIGIN_DENIED',403);
  if((await cookies()).has(ROLE_SIMULATION_COOKIE))return failure('FINANCE_WRITE_DENIED',403);
  if(Number(request.headers.get('content-length')??0)>30000)return failure('FINANCE_PERIOD_INVALID_REQUEST',400);
  const input=await request.json().catch(()=>null);
  const {orgId}=await params;
  const db=await createClient();
  const usePeriodRpc=financeUsesPeriodRpc(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN,
   process.env.P6ONE_FINANCE_PERIOD_RPC_REHEARSAL==='1');
  const saved=await executeFinancePeriodCommand(orgId,input,{
   resolveTenant:async reference=>(await financeReadAuthority(reference,getUiContext)).organizationId,
   authorizeCanonicalWrite:async organizationId=>{
    const decision=await db.rpc('p6one_authorize' as never,{
      p_organization_id:organizationId,p_module_key:'finance',p_permission_key:'WRITE',
     } as never);
    if(decision.error)throw new FinancePeriodCommandError('FINANCE_AUTHORITY_UNAVAILABLE',503);
    return decision.data===true;
   },
   authorizeScopes:async(organizationId,scopes,operation)=>{
    await Promise.all(scopes.map(scope=>requireOrganizationAccess({
     orgId:organizationId,module:'finance',submodule:financeAuthoritySubmodules[scope],
     action:operation==='create'?'create':'edit',authorizeMembershipRoles:false,
     allowPlatformSuperadmin:false,requireMembership:true,
    }).catch(error=>{
     if(error instanceof OrganizationAuthorizationError)throw new FinancePeriodCommandError(error.code,error.status);
     throw new FinancePeriodCommandError('FINANCE_AUTHORITY_UNAVAILABLE',503);
    })));
    return true;
   },
   projectExists:async(organizationId,projectId)=>{
    const project=await db.from('project_projects').select('id').eq('id',projectId)
     .eq('organization_id',organizationId).is('archived_at',null).maybeSingle();
    if(project.error)throw new FinancePeriodCommandError('FINANCE_PERIOD_SOURCE_UNAVAILABLE',503);
    return Boolean(project.data);
   },
   readPeriod:async({organizationId,projectId,recordId,periodStart})=>{
    const period=await db.from('project_financial_periods').select(periodCommandProjection).eq('id',recordId)
     .eq('organization_id',organizationId).eq('project_id',projectId).eq('period_start',periodStart)
     .is('archived_at',null).maybeSingle();
    if(period.error?.code==='42501')throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
    if(period.error)throw new FinancePeriodCommandError('FINANCE_PERIOD_SOURCE_UNAVAILABLE',503);
    return period.data as unknown as Record<string,unknown>|null;
   },
   createPeriod:async row=>{
    if(usePeriodRpc)return savePeriod(db,{
     p_organization_id:row.organization_id,p_project_id:row.project_id,p_operation:'create',p_period_start:row.period_start,
     p_values:Object.fromEntries(Object.entries(row).filter(([key])=>!derivedCreateFields.has(key))),
    });
    const result=await db.from('project_financial_periods').insert(row as TablesInsert<'project_financial_periods'>)
     .select('id,updated_at').maybeSingle();
    if(result.error?.code==='23505')throw new FinancePeriodCommandError('FINANCE_PERIOD_DUPLICATE',409);
    if(result.error?.code==='42501')throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
    throwFinancePeriodConflict(result.error);
    if(result.error||!result.data)throw new FinancePeriodCommandError('FINANCE_PERIOD_SAVE_UNCONFIRMED',503);
    return {id:result.data.id,updatedAt:result.data.updated_at};
   },
   updatePeriod:async({organizationId,projectId,recordId,periodStart,expectedUpdatedAt},patch)=>{
    if(usePeriodRpc)return savePeriod(db,{
     p_organization_id:organizationId,p_project_id:projectId,p_operation:'update',p_period_start:periodStart,
     p_record_id:recordId,p_expected_updated_at:expectedUpdatedAt,p_values:patch,
    });
    const result=await db.from('project_financial_periods').update(patch as TablesUpdate<'project_financial_periods'>)
     .eq('id',recordId).eq('organization_id',organizationId).eq('project_id',projectId)
     .eq('period_start',periodStart).eq('updated_at',expectedUpdatedAt).is('archived_at',null)
     .select('id,updated_at').maybeSingle();
    if(result.error?.code==='42501')throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
    throwFinancePeriodConflict(result.error);
    if(result.error)throw new FinancePeriodCommandError('FINANCE_PERIOD_SAVE_UNCONFIRMED',503);
    return result.data?{id:result.data.id,updatedAt:result.data.updated_at}:null;
   },
  });
  return NextResponse.json({ok:true,recordId:saved.id,updatedAt:saved.updatedAt},{headers});
 }catch(error){
  if(error instanceof FinancePeriodCommandError)return failure(error.code,error.status);
  const code=error instanceof Error?error.message:'';
  if(code==='AUTH_REQUIRED')return failure(code,401);
  if(code==='FINANCE_READ_DENIED'||code==='TENANT_DENIED')return failure('FINANCE_WRITE_DENIED',403);
  if(code.startsWith('FINANCE_PERIOD_INVALID_'))return failure(code,400);
  return failure('FINANCE_PERIOD_COMMAND_UNAVAILABLE',503);
 }
}
