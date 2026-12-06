import 'server-only';
import {createClient} from '@/lib/supabase/server';
import {projectResourceProjection,projectResourceMonthlyProjection} from '@/lib/projects/projectResourceProjection';
import {isEligibleEmployee,type ResourcePerson,type ResourceSources,type ResourceAssignment} from '@/lib/projects/resourceWorkloadEngine';
import {resourceTimeEntries} from '@/lib/hr/resourceTime';
import {projectWorkloadChartProjection} from '@/lib/projects/projectWorkloadChartProjection';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {readResourceCapacityAbsences} from '@/lib/hr/resourceCapacityAbsencesSource';
import {resourceSourceFailureKind} from '@/lib/hr/resourceSourceAvailability';
import {missingResourceCapacityRpc} from '@/lib/hr/resourceSourceCompatibility';
import type {ResourceTaskPlan} from '@/lib/hr/resourceTaskPlans';
import {requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {projectResourceExportAllowed} from '@/lib/projects/projectResourceExport';
import {projectStaffingCoverage,type ProjectStaffingCoverageAssignment} from '@/lib/projects/projectStaffingCoverage';

export function canExportProjectResourceWorkload(tenantId:string,projectId:string){
 return projectResourceExportAllowed(
  async()=>{await requireOrganizationAccess({orgId:tenantId,module:'projects',submodule:'portefeuille projets',action:'export',resource:{type:'project',id:projectId},authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true});return true;},
  async()=>{await requireOrganizationAccess({orgId:tenantId,module:'hr',submodule:'charge',action:'export',authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true});return true;}
 );
}

type CapacityPerson=ResourcePerson&{is_active:boolean|null;employment_status:string|null};
type CapacityInputs=Pick<ResourceSources,'contracts'|'absences'|'schedules'|'calendars'|'holidays'>&{
 people:CapacityPerson[];assignments:ResourceAssignment[];
};
type Db=Awaited<ReturnType<typeof createClient>>;

async function readCapacityInputs(db:Db,tenantId:string,from:string,to:string,employeeIds:readonly string[]):Promise<CapacityInputs>{
 const [contracts,absences,assignments,employees,people,schedules,calendars,holidays]=await Promise.all([
  db.from('hr_employee_contracts').select('employee_id,status,is_primary,start_date,end_date,weekly_hours,daily_working_hours,activity_rate,working_time_type,work_schedule_id,weekly_pattern,weekly_work_pattern').eq('organization_id',tenantId),
  readResourceCapacityAbsences(tenantId,employeeIds,{from,to},args=>db.rpc('p6one_hr_capacity_absences' as never,args as never)),
  db.from('project_staffing_assignments').select('employee_id,project_id,assignment_status,start_date,end_date,planned_hours').eq('organization_id',tenantId).in('assignment_status',['planned','confirmed','active']),
  db.from('project_staffing_employee_overview').select('employee_id,is_active,employment_status').eq('organization_id',tenantId),
  db.from('hr_employees').select('id,site_id,country_code,arrival_date,departure_date,site:hr_sites(country_code)').eq('organization_id',tenantId),
  db.from('hr_work_schedules').select('id,monday_hours,tuesday_hours,wednesday_hours,thursday_hours,friday_hours,saturday_hours,sunday_hours').eq('organization_id',tenantId),
  db.from('hr_holiday_calendars').select('id,site_id,country_code,is_default,is_active,created_at').eq('organization_id',tenantId),
  db.from('hr_holidays').select('calendar_id,holiday_date,is_working_day,hours_override').eq('organization_id',tenantId),
 ]);
 if(missingResourceCapacityRpc(absences.error))throw Error('RESOURCE_CAPACITY_ABSENCES_UNAVAILABLE');
 if(resourceSourceFailureKind(absences.error)==='permission')throw Error('RESOURCE_READ_DENIED');
 if(absences.error||[contracts,assignments,employees,people,schedules,calendars,holidays].some(result=>result.error||Array.isArray(result.data)&&result.data.length>=1000))throw Error('RESOURCE_SOURCE_UNAVAILABLE');
 const byId=new Map(people.data?.map(row=>[row.id,row]));
 return {
  contracts:contracts.data??[],absences:absences.data??[],assignments:assignments.data??[],
  people:(employees.data??[]).flatMap(row=>row.employee_id?[{...byId.get(row.employee_id),id:row.employee_id,is_active:row.is_active,employment_status:row.employment_status}]:[]),
  schedules:schedules.data??[],calendars:calendars.data??[],holidays:holidays.data??[],
 };
}

/** Capacity aggregates only: no contract, absence description or other project identity leaves the server. */
export async function readProjectResourceProjection(db:Awaited<ReturnType<typeof createClient>>,tenantId:string,projectId:string,tasks:{id:string;startDate:string;dueDate:string}[],people:{id:string;name:string}[],staffingAssignments:readonly ProjectStaffingCoverageAssignment[]){
 const decision=await db.rpc('p6one_authorize' as never,{p_organization_id:tenantId,p_module_key:'resources',p_permission_key:'READ'} as never);
 if(decision.error||decision.data!==true)throw Error('RESOURCE_READ_DENIED');
 const starts=tasks.map(task=>task.startDate).filter(Boolean).sort();const ends=tasks.map(task=>task.dueDate).filter(Boolean).sort();
 if(!starts.length||!ends.length)throw Error('RESOURCE_HORIZON_UNAVAILABLE');
 const [capacity,entries,taskPlans]=await Promise.all([
  readCapacityInputs(db,tenantId,starts[0],ends.at(-1)!,people.map(person=>person.id)),
  db.from('hr_time_activity_entries').select('employee_id,canonical_project_id,activity_date,total_hours,validation_manager_status,manager_validated_at,archived_at').eq('organization_id',tenantId).eq('canonical_project_id',projectId).eq('validation_manager_status','approved').is('archived_at',null),
  resourcePagedCollection<ResourceTaskPlan>((from,to)=>db.from('project_tasks').select('id,project_id,parent_task_id,task_kind,status,archived_at,assignee_employee_id,start_date,due_date,planned_hours',{count:'exact'}).eq('organization_id',tenantId).eq('project_id',projectId).order('id').range(from,to),row=>row.id)
   .then(rows=>({available:true,rows,reason:null})).catch(()=>({available:false,rows:[] as ResourceTaskPlan[],reason:'Planning Projet inaccessible ou incomplet ; aucun remplacement par la charge affectée.'})),
 ]);
 if(entries.error||Array.isArray(entries.data)&&entries.data.length>=1000)throw Error('RESOURCE_SOURCE_UNAVAILABLE');
 const eligible=new Set(capacity.people.filter(row=>row.is_active!==null&&row.employment_status!==null&&isEligibleEmployee({is_active:row.is_active,employment_status:row.employment_status})).map(row=>row.id));
 if(capacity.assignments.some(row=>row.project_id===projectId&&!eligible.has(row.employee_id)))throw Error('RESOURCE_STAFFING_INELIGIBLE');
 const input={projectId,startDate:starts[0],endDate:ends.at(-1)!,people:people.map(person=>({...capacity.people.find(row=>row.id===person.id),...person})),contracts:capacity.contracts,absences:capacity.absences,assignments:capacity.assignments,timeEntries:resourceTimeEntries(entries.data??[]),schedules:capacity.schedules,calendars:capacity.calendars,holidays:capacity.holidays};
 const canExportWorkload=await canExportProjectResourceWorkload(tenantId,projectId);
 const workloadChart=projectWorkloadChartProjection({projectId,startDate:input.startDate,endDate:input.endDate,people:input.people,sources:input,assignments:input.assignments,timeEntries:input.timeEntries,taskPlans,measurementDate:new Date().toISOString().slice(0,10)});
 // Missing capacity must not hide approved Time or a known task plan from the
 // new chart. Preserve the legacy summary only when its stricter contract is
 // calculable; absence is returned as null, never a zero-filled replacement.
 let legacy:ReturnType<typeof projectResourceProjection>|null=null;
 try{legacy=projectResourceProjection(input);}catch(error){if(!(error instanceof Error)||error.message!=='RESOURCE_CAPACITY_UNAVAILABLE')throw error;}
 return {...legacy,monthly:legacy?projectResourceMonthlyProjection(input):[],workloadChart,canExportWorkload,staffingCoverage:projectStaffingCoverage(taskPlans,projectId,tasks,staffingAssignments)};
}
