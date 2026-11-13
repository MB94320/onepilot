import {resourceAssignedLoad,type ResourceAssignment,type ResourcePerson,type ResourceSources} from '../projects/resourceWorkloadEngine.ts';
export type ResourceTaskPlan={id:string;project_id:string;parent_task_id?:string|null;task_kind?:string|null;status?:string|null;archived_at?:string|null;assignee_employee_id:string|null;start_date:string|null;due_date:string|null;planned_hours:number|null};
export type ResourceTaskPlanSource={available:boolean;rows:readonly ResourceTaskPlan[];reason:string|null};
const dateValid=(value:string|null):value is string=>{if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;};
/** Project remains the plan master. Only dated, employee-attributed leaf tasks
 * are projected. Parent estimates are never counted again with their children.
 * This is planned effort, not an assignment, remaining effort or actual Time.
 * The canonical dated workload distributor supplies the period weights. */
export function resourceTaskPlanLoad(person:ResourcePerson,from:string,to:string,sources:ResourceSources,source?:ResourceTaskPlanSource){
 if(!source?.available)return {planned:null,entries:0,plans:[] as ResourceAssignment[],reason:source?.reason??'Plan Projet non accessible ou non raccordé.'};
 const parentIds=new Set(source.rows.flatMap(row=>row.parent_task_id?[row.parent_task_id]:[]));
 const tasks=source.rows.filter(row=>row.assignee_employee_id===person.id&&!row.archived_at&&!['cancelled','canceled','archived'].includes(row.status??'')&&!parentIds.has(row.id)&&(!row.task_kind||row.task_kind==='task'))
  .filter(row=>!dateValid(row.start_date)||!dateValid(row.due_date)||row.due_date<row.start_date||row.start_date<=to&&row.due_date>=from);
 const invalid=tasks.some(row=>!dateValid(row.start_date)||!dateValid(row.due_date)||row.due_date<row.start_date||row.planned_hours===null||!Number.isFinite(row.planned_hours)||row.planned_hours<0);
 if(invalid)return {planned:null,entries:tasks.length,plans:[] as ResourceAssignment[],reason:'Plan individuel incomplet : heures ou période de tâche Projet non renseignées.'};
 const plans:ResourceAssignment[]=tasks.filter(row=>row.start_date!<=to&&row.due_date!>=from).map(row=>({employee_id:person.id,project_id:row.project_id,assignment_status:'planned',start_date:row.start_date!,end_date:row.due_date!,planned_hours:row.planned_hours}));
 if(!plans.length)return {planned:null,entries:0,plans,reason:'Aucun plan individuel daté recensé sur cette période.'};
 const planned=resourceAssignedLoad(person,from,to,plans,sources);
 return {planned,entries:plans.length,plans,reason:planned===null?'Répartition du plan non calculable selon le contrat/calendrier applicable.':null};
}
