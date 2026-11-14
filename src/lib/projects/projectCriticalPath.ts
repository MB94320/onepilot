import {calculatePlanningNetwork,planningSummaryTaskIds,type PlanningDependency,type PlanningTask} from '../business/projectPlanning.ts';

type ScopedTask = PlanningTask & {project_id?: unknown};
type ProjectDependencyId = {from:string;to:string};

export function planningDependencyIds(link:PlanningDependency):ProjectDependencyId {
 return {from:String(link.predecessor_task_id??link.predecessor_id??''),to:String(link.successor_task_id??link.successor_id??'')};
}

export function groupProjectPlanningRows<T extends ScopedTask>(rows:readonly T[]){
 const groups=new Map<string,T[]>();
 rows.forEach((row,index)=>{
  // Missing project IDs are never merged on a display label.
  const key=typeof row.project_id==='string'&&row.project_id.trim()?row.project_id:`task:${String(row.id??index)}`;
  const existing=groups.get(key);
  if(existing)existing.push(row);
  else groups.set(key,[row]);
 });
 return groups;
}
export function projectPlanningSummaryGroups(tasks:readonly ScopedTask[]){
 return new Map([...groupProjectPlanningRows(tasks)].map(([key,rows])=>[key,planningSummaryTaskIds(rows)]));
}

export function isProjectPlanningSummary(task:ScopedTask,groups:ReadonlyMap<string,ReadonlySet<string>>){
 const project=typeof task.project_id==='string'&&task.project_id.trim()?task.project_id:`task:${String(task.id)}`;
 return groups.get(project)?.has(String(task.id))??false;
}

type ScopedDependency = PlanningDependency & {project_id?: unknown};

/** Keep the PERT chart and its drawer on the same already-authorized project scope. */
export function projectCriticalPathScope<T extends ScopedTask,D extends ScopedDependency>(
 projectId: string, rows: readonly T[], dependencies: readonly D[],
) {
 const tasks=rows.filter(row=>row.project_id===projectId);
 const taskIds=new Set(tasks.map(row=>String(row.id)));
 const links=dependencies.filter(link=>{
  const {from,to}=planningDependencyIds(link);
  return link.project_id===projectId&&taskIds.has(from)&&taskIds.has(to);
 });
 return {tasks,dependencies:links};
}

export function projectPlanningNetworks<T extends ScopedTask,D extends ScopedDependency>(tasks:readonly T[],dependencies:readonly D[]){
 const groups=groupProjectPlanningRows(tasks);
 return [...groups.entries()].flatMap(([key,rows])=>{
  if(rows[0]?.project_id!==key)return [];
  const scope=projectCriticalPathScope(key,rows,dependencies);
  return [{key,network:calculatePlanningNetwork(scope.tasks,scope.dependencies),dependencies:scope.dependencies}];
 });
}
