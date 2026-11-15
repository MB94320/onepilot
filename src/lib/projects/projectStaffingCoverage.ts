import {planningSummaryTaskIds} from '../business/projectPlanning.ts';
import {staffingTimeEligibleStatuses} from '../hr/staffingRecordNavigation.ts';
import type {ResourceTaskPlanSource} from '../hr/resourceTaskPlans.ts';
import {isPlanningDate} from './planningRecord.ts';
import type {ProjectStaffingAssignment} from './projectStaffingRead.ts';

export type ProjectStaffingCoverageAssignment=Pick<ProjectStaffingAssignment,'task_id'|'planned_hours'|'assignment_status'|'start_date'|'end_date'>;

export type ProjectStaffingCoverage={
 tasks:number;unknownTasks:number;plannedHours:number|null;coveredHours:number|null;remainingHours:number|null;understaffedTasks:number|null;coveragePercent:number|null;
};

const inactiveActivities=new Set(['archived','cancelled','canceled','closed','done','completed']);

/** Project effort uses open WBS activities and the exact registered commitments of
 * each activity. The separate Resources engine supplies horizon capacity. */
export function projectStaffingCoverage(
 source:ResourceTaskPlanSource,projectId:string,references:readonly {id:string}[],assignments:readonly ProjectStaffingCoverageAssignment[],
):ProjectStaffingCoverage|null{
 if(!source.available||source.rows.some(row=>row.project_id!==projectId))return null;
 const expected=new Set(references.map(row=>row.id));
 const present=source.rows.filter(row=>!row.archived_at);
 const presentIds=new Set(present.map(row=>row.id));
 if(expected.size!==references.length||presentIds.size!==present.length||expected.size!==presentIds.size||
    present.some(row=>!row.id||!expected.has(row.id)))return null;

 const summaries=planningSummaryTaskIds(source.rows);
 const activities=present.filter(row=>!inactiveActivities.has(String(row.status??'').toLowerCase())&&
  !summaries.has(row.id)&&!['milestone','jalon'].includes(String(row.task_kind??'').trim().toLowerCase()));
 const commitments=new Map<string,ProjectStaffingCoverageAssignment[]>();
 for(const row of assignments){
  if(!row.task_id||!staffingTimeEligibleStatuses.some(status=>status===row.assignment_status))continue;
  const linked=commitments.get(row.task_id);
  if(linked)linked.push(row);
  else commitments.set(row.task_id,[row]);
 }

 let plannedHours=0,coveredHours=0,remainingHours=0,understaffedTasks=0,unknownTasks=0,plannedUnknown=false;
 for(const task of activities){
  const plan=task.planned_hours;
  if(typeof plan!=='number'||!Number.isFinite(plan)||plan<0){plannedUnknown=true;unknownTasks++;continue;}
  plannedHours+=plan;
  const linked=commitments.get(task.id)??[];
  const start=task.start_date,end=task.due_date;
  if(linked.length&&(!isPlanningDate(start)||!isPlanningDate(end)||end<start||linked.some(row=>
   !Number.isFinite(row.planned_hours)||row.planned_hours<0||!isPlanningDate(row.start_date)||!isPlanningDate(row.end_date)||
   row.end_date<row.start_date||row.start_date<start||row.end_date>end))){
   unknownTasks++;
   continue;
  }
  const committed=linked.reduce((total,row)=>total+row.planned_hours,0);
  const covered=Math.min(plan,committed);
  const remaining=Math.max(0,plan-covered);
  coveredHours+=covered;
  remainingHours+=remaining;
  if(remaining>1e-8)understaffedTasks++;
 }
 return {tasks:activities.length,unknownTasks,plannedHours:plannedUnknown?null:plannedHours,
  coveredHours:unknownTasks?null:coveredHours,remainingHours:unknownTasks?null:remainingHours,understaffedTasks:unknownTasks?null:understaffedTasks,
  coveragePercent:!unknownTasks&&plannedHours>0?Math.min(100,coveredHours/plannedHours*100):null};
}
