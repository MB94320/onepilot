import {calculatePlanningNetwork,planningSummaryTaskIds,type PlanningDependency,type PlanningNetwork,type PlanningTask} from '../business/projectPlanning.ts';
import {resourcePagedCollection,type ResourcePage} from '../hr/resourcePagedCollection.ts';

export function readProjectPlanningCollection<T extends {id:string}>(read:(from:number,to:number)=>PromiseLike<ResourcePage<T>>){
 return resourcePagedCollection(read,row=>row.id,500,20000);
}

export class ProjectPlanningTasksUnavailable extends Error {
 constructor(cause:unknown){
  super('PROJECT_PLANNING_TASKS_UNAVAILABLE',{cause});
 }
}

export const projectPlanningDependencyMessage=(english:boolean)=>english
 ?'Project dependencies could not be read completely. The critical path and its export are unavailable until the source is verified.'
 :'La lecture des dépendances du projet est incomplète. Le chemin critique et son export sont indisponibles jusqu’à vérification de la source.';


type ScopedTask = PlanningTask & {project_id?: unknown};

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

/** Metrics are calculated before display filters. The result retains only
 * visible activity details while showing the duration of the authorized network. */
export function projectPlanningNetworks<T extends ScopedTask,D extends ScopedDependency>(
 visibleTasks:readonly T[],dependencies:readonly D[]|null,authorizedTasks:readonly T[],
){
 const visibleGroups=groupProjectPlanningRows(visibleTasks);
 const authorizedGroups=groupProjectPlanningRows(authorizedTasks);
 const dependencyGroups=new Map<string,D[]>();
 for(const dependency of dependencies??[]){
  if(typeof dependency.project_id!=='string')continue;
  const links=dependencyGroups.get(dependency.project_id);
  if(links)links.push(dependency);
  else dependencyGroups.set(dependency.project_id,[dependency]);
 }
 return [...visibleGroups.entries()].flatMap(([key,rows])=>{
  if(rows[0]?.project_id!==key)return [];
  const fullDependencies=dependencyGroups.get(key)??[];
  const fullNetwork:PlanningNetwork=dependencies===null
   ?{nodes:[],links:[],projectDuration:null,error:projectPlanningDependencyMessage(false),excludedSummaries:0}
   :calculatePlanningNetwork(authorizedGroups.get(key)??[],fullDependencies);
  const visibleIds=new Set(rows.map(row=>String(row.id)));
  const displayLinks=fullNetwork.links.filter(link=>visibleIds.has(link.from)&&visibleIds.has(link.to));
  const network:PlanningNetwork={
   ...fullNetwork,
   links:displayLinks,
   nodes:fullNetwork.nodes.filter(node=>visibleIds.has(node.id)).map(node=>({...node,
    predecessors:node.predecessors.filter(id=>visibleIds.has(id)),
    successors:node.successors.filter(id=>visibleIds.has(id)),
   })),
  };
  const hiddenActivities=fullNetwork.nodes.length-network.nodes.length;
  return [{key,network,hiddenActivities,visibleTasks:rows}];
 });
}
