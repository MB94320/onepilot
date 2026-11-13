import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {requireProjectEditAccess} from '@/lib/server/authorization/projectEditAccess';
import {OrganizationAuthorizationError} from '@/lib/server/authorization/requireOrganizationAccess';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {validStaffingInput,staffingSafeColumns} from '@/lib/projects/staffingContract';
import {readProjectResourceProjection} from '@/lib/server/projects/resourceProjection';
import {readProjectResourceScope} from '@/lib/projects/projectResourceScope';
import {readProjectResourceSkills} from '@/lib/server/projects/resourceSkillsProjection';
const headers={'Cache-Control':'private, no-store'};
type Context={params:Promise<{orgId:string;id:string}>};
async function scoped(context:Context){
 const {orgId,id}=await context.params;let ctx:Awaited<ReturnType<typeof getUiContext>>;try{ctx=await getUiContext(orgId);}catch(error){throw new OrganizationAuthorizationError(error instanceof Error&&error.message==='TENANT_DENIED'?'GRANT_DENIED':'AUTHORIZATION_BACKEND_ERROR',error instanceof Error&&error.message==='TENANT_DENIED'?403:503);}const tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);
 if(!ctx||!tenant||!ctx.allowedModules.includes('projects'))throw new OrganizationAuthorizationError('GRANT_DENIED',403);
 const db=await createClient();
 // Reuse the exact project READ guard and its safe Resource/WBS projection. No private HR fields.
 const projected=await readProjectResourceScope((name,args)=>db.rpc(name as never,args as never),tenant.id,id);
 if(projected.error){if(projected.error.code==='42501')throw new OrganizationAuthorizationError('GRANT_DENIED',403);throw Error(projected.error.message);}
 return {db,orgId,id,tenant,detail:projected.data as unknown as {people:{id:string;name:string}[];currentSnapshot:{project:{id:string;code:string};tasks:{id:string;name:string;plannedHours:number;startDate:string;dueDate:string}[]}}};
}
function failure(error:unknown){return NextResponse.json({error:error instanceof OrganizationAuthorizationError?error.code:'STAFFING_DENIED',message:error instanceof OrganizationAuthorizationError?'Cette action n’est pas autorisée.':error instanceof Error?error.message:'Affectation non confirmée.'},{status:error instanceof OrganizationAuthorizationError?error.status:400,headers});}
export async function GET(_request:Request,context:Context){try{
 const s=await scoped(context);
 const [assignments,needs]=await Promise.all([
  s.db.from('project_staffing_assignments').select(staffingSafeColumns).eq('organization_id',s.tenant.id).eq('project_id',s.id).order('start_date'),
  s.db.from('project_staffing_needs').select('id,project_id,code,title,requested_hours,start_date,end_date,staffing_status').eq('organization_id',s.tenant.id).eq('project_id',s.id),
 ]);if(assignments.error||needs.error)throw Error('Lecture des affectations indisponible.');
 let canWrite=false;try{await requireProjectEditAccess(s.orgId,s.id);canWrite=true;}catch{/* Optional WRITE capability fails closed; the canonical READ guard above already succeeded. POST still requires WRITE independently. */}
 let workload=null;let workloadWarning:string|null=null;
 try{workload=await readProjectResourceProjection(s.db,s.tenant.id,s.id,s.detail.currentSnapshot.tasks,s.detail.people);}catch(error){workloadWarning=error instanceof Error?error.message:'RESOURCE_SOURCE_UNAVAILABLE';}
 let skills=null;let skillsWarning:string|null=null;try{skills=await readProjectResourceSkills(s.db,s.tenant.id,s.id,assignments.data??[],s.detail.people,needs.data??[]);}catch{skillsWarning='RESOURCE_SKILLS_UNAVAILABLE';}
 return NextResponse.json({project:s.detail.currentSnapshot.project,assignments:assignments.data,needs:needs.data,people:s.detail.people,tasks:s.detail.currentSnapshot.tasks,canWrite,workload,workloadWarning,skills,skillsWarning},{headers});
}catch(error){return failure(error);}}
export async function POST(request:Request,context:Context){try{
 if(!sameOriginBusinessRequest(request))throw new OrganizationAuthorizationError('INVALID_REQUEST',403);
 const input=await request.json();if(!validStaffingInput(input))throw Error('Vérifiez les références, dates, heures, allocation et motif.');
 const s=await scoped(context);await requireProjectEditAccess(s.orgId,s.id);
 const task=s.detail.currentSnapshot.tasks.find(t=>t.id===input.taskId);
 if(!task||!s.detail.people.some(p=>p.id===input.employeeId))throw Error('Ressource ou tâche hors périmètre.');
 if(input.startDate<task.startDate||input.endDate>task.dueDate)throw Error('Les dates doivent rester dans la période de la tâche.');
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
