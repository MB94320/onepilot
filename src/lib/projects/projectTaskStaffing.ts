import {projectDetailReturnScope,projectPlanningTaskId} from './projectDetailNavigation.ts';
import {isPlanningDate} from './planningRecord.ts';
import {validStaffingInput,type StaffingInput} from './staffingContract.ts';
import type {ProjectStaffingAssignment} from './projectStaffingRead.ts';

type Search = Pick<URLSearchParams,'getAll'>;
type PlanningView = 'planning'|'architecture';
type StaffingTask = {id:string;name:string;startDate:string;dueDate:string;plannedHours:number};

export const clearProjectTaskStaffing = {
 projectStaffingTask:'',projectStaffingOrigin:'',projectStaffingAssignment:'',
} as const;

function single(search:Search,key:string){
 const values=search.getAll(key);
 return values.length===1?values[0]:null;
}

function projectHref(orgId:string,projectId:string,query:URLSearchParams){
 return `/${encodeURIComponent(orgId)}/projects/${projectId}?${query}`;
}

export function projectTaskStaffingHref(orgId:string,projectId:string,taskId:string,view:PlanningView,search:Search){
 const project=projectPlanningTaskId(projectId),task=projectPlanningTaskId(taskId);
 if(!orgId||!project||!task)return null;
 const origin=projectDetailReturnScope(search,view);
 origin.set('view',view);
 if(origin.toString().length>3000)origin.delete('wbsFilters');
 return projectHref(orgId,project,new URLSearchParams({view:'team',projectStaffingTask:task,projectStaffingOrigin:origin.toString()}));
}

export function readProjectTaskStaffing(search:Search){
 const requested=search.getAll('projectStaffingTask').length>0||search.getAll('projectStaffingOrigin').length>0;
 const encoded=single(search,'projectStaffingOrigin');
 const origin=encoded&&encoded.length<=3000?new URLSearchParams(encoded):null;
 const view=origin&&single(origin,'view');
 const id=projectPlanningTaskId(single(search,'projectStaffingTask'));
 if(single(search,'view')!=='team'||!id||!origin||(view!=='planning'&&view!=='architecture'))return {requested,id:null,origin:null,view:null} as const;
 return {requested,id,origin,view} as const;
}

export function scopedProjectTaskStaffing(projectId:string,source:{project:{id:string};tasks:readonly StaffingTask[];assignments:readonly ProjectStaffingAssignment[]} | undefined,selection:ReturnType<typeof readProjectTaskStaffing>){
 const project=projectPlanningTaskId(projectId);
 if(!selection.id||!project||!source||project!==projectPlanningTaskId(source.project.id))return null;
 const matches=source.tasks.filter(task=>projectPlanningTaskId(task.id)===selection.id);
 if(matches.length!==1)return null;
 const [task]=matches;
 const assignments=source.assignments.filter(row=>row.task_id===task.id);
 const committedHours=assignments.filter(row=>['planned','confirmed','active'].includes(row.assignment_status)).reduce((sum,row)=>sum+row.planned_hours,0);
 const plannedHours=Number.isFinite(task.plannedHours)&&task.plannedHours>=0?task.plannedHours:null;
 return {task,assignments,committedHours,plannedHours,remainingHours:plannedHours===null?null:Math.max(0,plannedHours-committedHours)};
}

export function projectTaskStaffingReturnHref(orgId:string,projectId:string,selection:ReturnType<typeof readProjectTaskStaffing>,task:StaffingTask){
 const project=projectPlanningTaskId(projectId);
 if(!orgId||!project||selection.id!==task.id||!selection.origin||!selection.view)return null;
 const query=projectDetailReturnScope(selection.origin,selection.view);
 query.set('view',selection.view);
 query.set('planningTask',task.id);
 return projectHref(orgId,project,query);
}

export function hasProjectTaskStaffingPeriod(task:StaffingTask){
 return isPlanningDate(task.startDate)&&isPlanningDate(task.dueDate)&&task.startDate<=task.dueDate;
}

export function validProjectTaskStaffingInput(input:StaffingInput,task:StaffingTask){
 return hasProjectTaskStaffingPeriod(task)&&validStaffingInput(input)&&input.taskId===task.id&&
  input.startDate>=task.startDate&&input.endDate<=task.dueDate;
}

export function projectTaskStaffingReceipt(rows:readonly ProjectStaffingAssignment[],input:StaffingInput){
 const matches=rows.filter(row=>row.id===input.id);
 if(matches.length!==1)return null;
 const [row]=matches;
 if(row.task_id!==input.taskId||row.employee_id!==input.employeeId||row.staffing_need_id!==(input.needId||null)||
  row.start_date!==input.startDate||row.end_date!==input.endDate||row.planned_hours!==Number(input.plannedHours.toFixed(2))||
  row.allocation_percent!==Number(input.allocationPercent.toFixed(4))||row.assignment_reason!==input.reason.trim()||
  row.assignment_status!=='planned'||!Number.isFinite(Date.parse(row.updated_at)))return null;
 return row;
}
