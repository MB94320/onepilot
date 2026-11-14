import {NextResponse} from 'next/server';
import {pulseCollectionExcerpt,pulseCollectionPeriodLimit} from '@/lib/business/assistantFinanceCollections';
import {assistantProjectId} from '@/lib/business/assistantProjectFacts';
import {financeArtifactAuthority} from '@/lib/finance/authorization';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const failure=(status:number)=>NextResponse.json({error:status===400?'INVALID_PROJECT':status===401?'AUTH_REQUIRED':status===403?'COLLECTION_READ_DENIED':'COLLECTION_SOURCE_UNAVAILABLE'},{status,headers});

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const values=new URL(request.url).searchParams.getAll('project');
 const projectId=values.length===1?assistantProjectId(values[0]):null;
 if(!projectId)return failure(400);
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  if(!context)return failure(401);
  const tenant=context.tenants.find(item=>item.id===orgId||item.slug===orgId);
  if(!tenant||!['documents','projects','finance'].every(module=>context.allowedModules.includes(module)))return failure(403);

  const db=await createClient();
  const authority=await financeArtifactAuthority(orgId,'collections',{
   context:async()=>context,
   decide:async(organizationId,permission)=>{
    if(organizationId!==tenant.id)return {data:false,error:null};
    const {data,error}=await db.rpc('p6one_authorize' as never,{
     p_organization_id:organizationId,p_module_key:'finance',p_permission_key:permission,
    } as never);
    return {data,error};
   },
   guard:async(organizationId,submodule,action)=>{
    if(organizationId!==tenant.id)return {data:false,error:null};
    try{
     await requireOrganizationAccess({orgId:organizationId,module:'finance',submodule,action,authorizeMembershipRoles:false});
     return {data:true,error:null};
    }catch(error){
     if(error instanceof OrganizationAuthorizationError&&[403,404].includes(error.status))return {data:false,error:null};
     throw error;
    }
   },
  },'read');
  if(!authority.canRead)return failure(403);

  const access=await requireOrganizationAccess({orgId:tenant.id,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:projectId}});
  if(access.organizationId!==tenant.id)return failure(403);
  const projectRead=await db.rpc('p6one_authorize' as never,{
   p_organization_id:access.organizationId,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:projectId,
  } as never).abortSignal(request.signal);
  if(projectRead.error)return failure(503);
  if(projectRead.data!==true)return failure(403);

  const project=await db.from('project_projects').select('id,organization_id,currency').eq('organization_id',tenant.id)
   .eq('id',projectId).is('archived_at',null).abortSignal(request.signal).maybeSingle();
  if(project.error)return failure(503);
  if(project.data?.id!==projectId||project.data.organization_id!==tenant.id)return failure(403);

  const periods=await db.from('project_financial_periods')
   .select('id,organization_id,project_id,archived_at,period_start,invoice_reference,invoice_due_date,invoiced_amount,collected_amount,outstanding_amount,collection_status,comment,dispute_reason',{count:'exact'})
   .eq('organization_id',tenant.id).eq('project_id',projectId).is('archived_at',null)
   .order('period_start',{ascending:false}).order('id').limit(pulseCollectionPeriodLimit).abortSignal(request.signal);
  if(periods.error)return failure(503);
  const source=pulseCollectionExcerpt(periods.data,periods.count,tenant.id,projectId,project.data.currency,new Date().toISOString().slice(0,10));
  return source?NextResponse.json(source,{headers}):failure(503);
 }catch(error){
  if(error instanceof OrganizationAuthorizationError){
   if(error.status===401)return failure(401);
   if(error.status===403||error.status===404)return failure(403);
  }
  if(error instanceof Error&&['TENANT_DENIED','FINANCE_READ_DENIED'].includes(error.message))return failure(403);
  return failure(503);
 }
}
