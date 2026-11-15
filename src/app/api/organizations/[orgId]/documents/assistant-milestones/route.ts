import {NextResponse} from 'next/server';
import {assistantProjectId} from '@/lib/business/assistantProjectFacts';
import {pulseProjectMilestoneLimit,pulseProjectMilestoneSource} from '@/lib/business/assistantProjectMilestones';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const failure=(status:number)=>NextResponse.json({
 error:status===400?'INVALID_PROJECT':status===401?'AUTH_REQUIRED':status===403?'MILESTONE_READ_DENIED':'MILESTONE_SOURCE_UNAVAILABLE',
},{status,headers});

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const values=new URL(request.url).searchParams.getAll('project');
 const projectId=values.length===1?assistantProjectId(values[0]):null;
 if(!projectId)return failure(400);
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  const {organizationId}=await documentReadAuthority(orgId,async()=>context);
  if(!context?.allowedModules.includes('projects'))return failure(403);
  const authority=await requireOrganizationAccess({orgId:organizationId,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:projectId}});
  if(authority.organizationId!==organizationId)return failure(403);

  const client=await createClient();
  const decision=await client.rpc('p6one_authorize' as never,{
   p_organization_id:organizationId,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:projectId,
  } as never).abortSignal(request.signal);
  if(decision.error)return failure(503);
  if(decision.data!==true)return failure(403);

  const project=await client.from('project_projects').select('id,organization_id')
   .eq('organization_id',organizationId).eq('id',projectId).is('archived_at',null).abortSignal(request.signal).maybeSingle();
  if(project.error)return failure(503);
  if(project.data?.id!==projectId||project.data.organization_id!==organizationId)return failure(403);

  const milestones=await client.from('project_milestones')
   .select('id,organization_id,project_id,archived_at,code,name,planned_date,forecast_date,actual_date,critical',{count:'exact'})
   .eq('organization_id',organizationId).eq('project_id',projectId).is('archived_at',null)
   .order('planned_date').order('id').limit(pulseProjectMilestoneLimit).abortSignal(request.signal);
  if(milestones.error)return failure(503);
  request.signal.throwIfAborted();
  const source=pulseProjectMilestoneSource(milestones.data,milestones.count,organizationId,projectId);
  return source?NextResponse.json(source,{headers}):failure(503);
 }catch(error){
  if(error instanceof OrganizationAuthorizationError){
   if(error.status===401)return failure(401);
   if(error.status===403||error.status===404)return failure(403);
  }
  if(error instanceof Error){
   if(error.message==='AUTH_REQUIRED')return failure(401);
   if(error.message==='TENANT_DENIED'||error.message==='DOCUMENT_READ_DENIED')return failure(403);
  }
  return failure(503);
 }
}
