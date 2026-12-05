import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {requireProjectEditAccess} from '@/lib/server/authorization/projectEditAccess';
import {OrganizationAuthorizationError,requireOrganizationAccess,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {validStaffingInput,validStaffingConfirmation,projectStaffingAssignmentId,staffingSafeColumns,type StaffingInput} from '@/lib/projects/staffingContract';
import {canExportProjectResourceWorkload,readProjectResourceProjection} from '@/lib/server/projects/resourceProjection';
import {projectStaffingReferences,readProjectResourceScope,readProjectStaffingView} from '@/lib/projects/projectResourceScope';
import {readProjectResourceSkills} from '@/lib/server/projects/resourceSkillsProjection';
import {readProjectStaffingWorkload,readStaffingCapacityTotals,staffingCapacityPeriod} from '@/lib/projects/staffingCapacityTotals';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
const headers={'Cache-Control':'private, no-store'};
type Context={params:Promise<{orgId:string;id:string}>};
const sourceErrors={
 project:{error:'STAFFING_PROJECT_SOURCE_UNAVAILABLE',message:'Les références Projet sont indisponibles.',status:503},
 assignments:{error:'STAFFING_ASSIGNMENTS_SOURCE_UNAVAILABLE',message:'Les affectations du projet sont indisponibles.',status:503},
 needs:{error:'STAFFING_NEEDS_SOURCE_UNAVAILABLE',message:'Les besoins du projet sont indisponibles.',status:503},
 missing:{error:'RESOURCE_NOT_FOUND',message:'Ce projet est introuvable.',status:404},
} as const;
class StaffingSourceError extends Error {
 readonly source:keyof typeof sourceErrors;
 constructor(source:keyof typeof sourceErrors){super(source);this.source=source;}
}
async function staffingContext(context:Context,allowExactCapacity=false){
 const {orgId,id}=await context.params;let ctx:Awaited<ReturnType<typeof getUiContext>>;try{ctx=await getUiContext(orgId);}catch(error){throw new OrganizationAuthorizationError(error instanceof Error&&error.message==='TENANT_DENIED'?'GRANT_DENIED':'AUTHORIZATION_BACKEND_ERROR',error instanceof Error&&error.message==='TENANT_DENIED'?403:503);}const tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);
 if(!ctx||!tenant)throw new OrganizationAuthorizationError('GRANT_DENIED',403);
 const projectModule=ctx.allowedModules.includes('projects');
 if(!projectModule&&(!allowExactCapacity||(await cookies()).has(ROLE_SIMULATION_COOKIE)))throw new OrganizationAuthorizationError('GRANT_DENIED',403);
 const db=await createClient();
 return {db,orgId,id,tenant,founder:ctx.isFounder,projectModule};
}
async function scoped(context:Context,forAssignment=false){
 const contextData=await staffingContext(context),{db,tenant,id}=contextData;
 // Reuse the exact project READ guard and its safe Resource/WBS projection. No private HR fields.
 const projected=await readProjectResourceScope((name,args)=>db.rpc(name as never,args as never),tenant.id,id,forAssignment);
 const scope=projectStaffingReferences(projected,id.toLowerCase());
 if(scope.kind==='denied')throw new OrganizationAuthorizationError('GRANT_DENIED',403);
 if(scope.kind==='not-found')throw new StaffingSourceError('missing');
 if(scope.kind!=='available')throw new StaffingSourceError('project');
 return {...contextData,references:scope.references};
}
function failure(error:unknown){
 if(error instanceof StaffingSourceError){const {status,...body}=sourceErrors[error.source];return NextResponse.json(body,{status,headers});}
 if(error instanceof OrganizationAuthorizationError)return NextResponse.json({error:error.code,message:error.status===503?'La vérification des droits est indisponible.':'Cette action n’est pas autorisée.'},{status:error.status,headers});
 return NextResponse.json({error:'STAFFING_DENIED',message:error instanceof Error?error.message:'Affectation non confirmée.'},{status:400,headers});
}
export async function GET(request:Request,context:Context){try{
 const search=new URL(request.url).searchParams;
 if(search.getAll('view').length===1&&search.get('view')==='project-reference'){
  const {orgId,id}=await context.params;
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return NextResponse.json({error:'INVALID_PROJECT_REFERENCE'},{status:400,headers});
  const access=await requireOrganizationAccess({orgId,...PILOT_ROUTE_POLICIES.projectDetail,
   allowExternalGrantOnlyMembership:true,resource:{type:'project',id}});
  const db=await createClient();
  if(access.role===null&&!access.platformSuperadmin){
   const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
   if(assurance.error||!assurance.data)throw new OrganizationAuthorizationError("AUTHORIZATION_BACKEND_ERROR",503);
   if(assurance.data.currentLevel!=="aal2")throw new OrganizationAuthorizationError("GRANT_DENIED",403);
  }
  const decision=await db.rpc('p6one_authorize' as never,{
   p_organization_id:access.organizationId,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:id,
  } as never);
  if(decision.error)throw new OrganizationAuthorizationError('AUTHORIZATION_BACKEND_ERROR',503);
  if(decision.data!==true)throw new OrganizationAuthorizationError('GRANT_DENIED',403);
  const result=await db.from('project_projects').select('id,organization_id')
   .eq('organization_id',access.organizationId).eq('id',id).is('archived_at',null).maybeSingle();
  if(result.error)throw new StaffingSourceError('project');
  if(!result.data)throw new StaffingSourceError('missing');
  return NextResponse.json({project:result.data},{headers});
 }
 if(search.getAll('view').length===1&&search.get('view')==='capacity-totals'){
  const from=search.get('from')??'',to=search.get('to')??'';
  if(search.getAll('from').length!==1||search.getAll('to').length!==1||!staffingCapacityPeriod(from,to))
   return NextResponse.json({error:'RESOURCE_HORIZON_UNAVAILABLE'},{status:400,headers});
  const {db,tenant,id,projectModule}=await staffingContext(context,true);
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return NextResponse.json({error:'INVALID_PROJECT_REFERENCE'},{status:400,headers});
  const result=await db.rpc('p6one_project_staffing_capacity' as never,{p_organization_id:tenant.id,p_project_id:id.toLowerCase(),p_from:from,p_to:to} as never);
  if(result.error?.code==='42501')return NextResponse.json({error:'RESOURCE_READ_DENIED'},{status:403,headers});
  const metrics=result.error?null:(projectModule?readStaffingCapacityTotals(result.data,from,to):null)??readProjectStaffingWorkload(result.data,from,to);
  return metrics?NextResponse.json(metrics,{headers}):NextResponse.json({error:'RESOURCE_SOURCE_UNAVAILABLE'},{status:503,headers});
 }
 const exportAuthority=search.getAll('view').length===1&&search.get('view')==='workload-export-authority';
 const s=await scoped(context,!exportAuthority&&search.get('view')!=='references');
 if(exportAuthority){
  const read=await s.db.rpc('p6one_authorize' as never,{p_organization_id:s.tenant.id,p_module_key:'resources',p_permission_key:'READ'} as never);
  if(read.error)throw new OrganizationAuthorizationError('AUTHORIZATION_BACKEND_ERROR',503);
  if(read.data!==true||!await canExportProjectResourceWorkload(s.tenant.id,s.references.project.id))
   throw new OrganizationAuthorizationError('GRANT_DENIED',403);
  return NextResponse.json({authorized:true},{headers});
 }
 let canWrite=false;try{await requireProjectEditAccess(s.orgId,s.id);canWrite=s.references.assignmentAuthority!==false;}catch{/* Optional WRITE capability fails closed; the canonical READ guard above already succeeded. POST still requires WRITE independently. */}
 const referencesOnly=new URL(request.url).searchParams.get('view')==='references';
 const result=await readProjectStaffingView(referencesOnly,s.references,canWrite,async()=>{
  const [assignments,needs]=await Promise.allSettled([
   canWrite&&s.references.assignmentRows ? Promise.resolve(s.references.assignmentRows) : resourcePagedCollection((from,to)=>s.db.from('project_staffing_assignments').select(staffingSafeColumns,{count:'exact'})
    .eq('organization_id',s.tenant.id).eq('project_id',s.id).order('start_date').order('id').range(from,to),row=>row.id),
   resourcePagedCollection((from,to)=>s.db.from('project_staffing_needs').select('id,project_id,code,title,requested_hours,start_date,end_date,staffing_status',{count:'exact'})
    .eq('organization_id',s.tenant.id).eq('project_id',s.id).order('id').range(from,to),row=>row.id),
  ]);
  if(assignments.status==='rejected')throw new StaffingSourceError('assignments');
  if(needs.status==='rejected')throw new StaffingSourceError('needs');
  const assignmentRows=assignments.value,needRows=needs.value;
  if(needRows.some(need=>need.project_id!==s.references.project.id))throw new StaffingSourceError('needs');
  const {tasks,people}=s.references;
  let workload=null;let workloadWarning:string|null=null;
  try{workload=await readProjectResourceProjection(s.db,s.tenant.id,s.references.project.id,tasks,people,assignmentRows);}catch(error){workloadWarning=error instanceof Error&&['RESOURCE_READ_DENIED','RESOURCE_HORIZON_UNAVAILABLE','RESOURCE_CAPACITY_ABSENCES_UNAVAILABLE','RESOURCE_STAFFING_INELIGIBLE','RESOURCE_PROJECTION_INCOMPLETE','RESOURCE_ACTUAL_UNAVAILABLE'].includes(error.message)?error.message:'RESOURCE_SOURCE_UNAVAILABLE';}
  let skills=null;let skillsWarning:string|null=null;
  try{skills=await readProjectResourceSkills(s.db,s.tenant.id,s.references.project.id,assignmentRows,people,needRows,s.founder);}catch(error){skillsWarning=error instanceof Error&&error.message==='RESOURCE_SKILLS_COVERAGE_UNAVAILABLE'?error.message:'RESOURCE_SKILLS_UNAVAILABLE';}
  return {assignments:assignmentRows,needs:needRows,workload,workloadWarning,skills,skillsWarning};
 });
 return NextResponse.json(result,{headers});
}catch(error){return failure(error instanceof StaffingSourceError||error instanceof OrganizationAuthorizationError?error:new StaffingSourceError('project'));}}
export async function POST(request:Request,context:Context){try{
 if(!sameOriginBusinessRequest(request))throw new OrganizationAuthorizationError('INVALID_REQUEST',403);
 const payload:unknown=await request.json();
 if(!validStaffingInput(payload)&&!validStaffingConfirmation(payload))throw Error('Vérifiez les références, dates, heures, allocation et motif.');
 const s=await scoped(context,true);await requireProjectEditAccess(s.orgId,s.id);
 if(s.references.assignmentAuthority===false)throw new OrganizationAuthorizationError('GRANT_DENIED',403);
 const confirmation='action' in payload;
 let input:StaffingInput;
 if(confirmation){
  if(!s.references.canConfirmAssignment||!s.references.assignmentRows)throw new OrganizationAuthorizationError('GRANT_DENIED',403);
  const existing=s.references.assignmentRows.find(row=>row.id===payload.id.toLowerCase()&&row.assignment_status==='planned');
  if(!existing?.task_id)throw Error('Affectation à confirmer indisponible. Rechargez la liste.');
  input={id:existing.id,updatedAt:payload.updatedAt,taskId:existing.task_id,employeeId:existing.employee_id,
   needId:existing.staffing_need_id??'',startDate:existing.start_date,endDate:existing.end_date,
   plannedHours:existing.planned_hours,allocationPercent:existing.allocation_percent,reason:existing.assignment_reason??''};
 }else input=payload;
 const task=s.references.tasks.find(t=>t.id===input.taskId);
 const choices=s.references.assignablePeople??s.references.people;
 if(!task||!choices.some(p=>p.id===input.employeeId))throw Error('Ressource ou tâche hors périmètre.');
 if(!task.startDate||!task.dueDate||input.startDate<task.startDate||input.endDate>task.dueDate)throw Error('Les dates doivent rester dans la période de la tâche.');
 if(s.references.assignmentRows){
  const result=await s.db.rpc('p6_project_staffing_assignment_write' as never,{
   p_tenant:s.tenant.id,p_project:s.references.project.id,p_assignment:input.id,p_expected_updated_at:input.updatedAt??null,
   p_task:input.taskId,p_employee:input.employeeId,p_need:input.needId||null,p_start:input.startDate,p_end:input.endDate,
   p_hours:input.plannedHours,p_allocation:input.allocationPercent,p_reason:input.reason.trim(),p_confirm:confirmation,
  } as never);
  if(result.error?.code==='42501')throw new OrganizationAuthorizationError('GRANT_DENIED',403);
  const receipt=result.data as {id?:string;organization_id?:string;project_id?:string;status?:string}|null;
  const expected=await projectStaffingAssignmentId(s.tenant.id,s.references.project.id,input);
  if(result.error||receipt?.id!==expected||receipt.organization_id!==s.tenant.id||receipt.project_id!==s.references.project.id||
     (confirmation&&receipt.status!=='confirmed'))
   throw Error('Affectation non confirmée. Rechargez la liste avant de réessayer.');
  return NextResponse.json({ok:true,id:receipt.id},{headers});
 }
 if(input.needId){const need=await s.db.from('project_staffing_needs').select('id').eq('id',input.needId).eq('organization_id',s.tenant.id).eq('project_id',s.id).maybeSingle();if(need.error||!need.data)throw Error('Besoin de staffing hors périmètre.');}
 const existing=await s.db.from('project_staffing_assignments').select(staffingSafeColumns).eq('id',input.id).eq('organization_id',s.tenant.id).eq('project_id',s.id).maybeSingle();if(existing.error)throw Error('Lecture avant modification impossible.');
 const patch={task_id:input.taskId,employee_id:input.employeeId,staffing_need_id:input.needId||null,start_date:input.startDate,end_date:input.endDate,planned_hours:input.plannedHours,allocation_percent:input.allocationPercent,assignment_reason:input.reason.trim()};
 // Stable client id makes creation retries idempotent without a new counter or parallel master.
 if(existing.data && !input.updatedAt){const same=Object.entries(patch).every(([key,value])=>existing.data![key as keyof typeof existing.data]===value);if(same)return NextResponse.json({ok:true,id:input.id},{headers});throw Error('Cette affectation existe déjà ; rechargez-la pour modifier.');}
 if(existing.data){if(!['draft','proposed','planned'].includes(existing.data.assignment_status))throw Error('Affectation engagée : modification directe interdite.');if(existing.data.updated_at!==input.updatedAt)throw Error('Affectation modifiée ailleurs ; rechargez avant d’enregistrer.');
  const result=await s.db.from('project_staffing_assignments').update(patch).eq('id',input.id).eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('updated_at',input.updatedAt!).select('id').maybeSingle();if(result.error||!result.data)throw Error('Modification refusée ou version périmée.');
 }else{if(input.updatedAt)throw Error('Affectation à modifier introuvable.');const result=await s.db.from('project_staffing_assignments').insert({...patch,id:input.id,organization_id:s.tenant.id,project_id:s.id,assignment_status:'planned'}).select('id').single();if(result.error)throw Error('Création refusée par la base ; aucune affectation confirmée.');}
 // Existing transaction triggers log real auth.uid(), before/after, without synthetic approval.
 return NextResponse.json({ok:true,id:input.id},{headers});
}catch(error){return failure(error);}}
