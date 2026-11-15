export type TaskDependencyParameters={dependency_type?:string;lag_days?:number;is_critical?:boolean};
export type TaskDependencyInput=string|({predecessor_task_id:string}&TaskDependencyParameters);
export type TaskDependencyBaseline={id:string;predecessor_task_id:string;dependency_type:string;lag_days:number;is_critical:boolean};
export const taskDependencyTypes=[{value:'FS',label:'Fin → Début'},{value:'SS',label:'Début → Début'},{value:'FF',label:'Fin → Fin'},{value:'SF',label:'Début → Fin'}];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validTaskDependencies(value:unknown,taskId:string):value is TaskDependencyInput[]{
 if(!Array.isArray(value)||value.length>500)return false;
 const ids=new Set<string>();
 for(const item of value){
  const id=typeof item==='string'?item:item&&typeof item==='object'&&!Array.isArray(item)?item.predecessor_task_id:null;
  if(typeof id!=='string'||!uuid.test(id)||id.toLowerCase()===taskId.toLowerCase()||ids.has(id.toLowerCase()))return false;
  ids.add(id.toLowerCase());if(typeof item==='string')continue;
  if(Object.keys(item).some(key=>!['predecessor_task_id','dependency_type','lag_days','is_critical'].includes(key)))return false;
  if('dependency_type' in item&&!taskDependencyTypes.some(type=>type.value===item.dependency_type))return false;
  if('lag_days' in item&&(!Number.isInteger(item.lag_days)||item.lag_days< -2147483648||item.lag_days>2147483647))return false;
  if('is_critical' in item&&typeof item.is_critical!=='boolean')return false;
 }
 return true;
}
type TaskDependencyEdge={predecessor_task_id?:unknown;successor_task_id?:unknown};

export function taskDependencyCycleCandidates(taskId:string,edges:readonly TaskDependencyEdge[]){
 const successors=new Map<string,string[]>();
 for(const edge of edges){
  if(typeof edge.predecessor_task_id!=='string'||typeof edge.successor_task_id!=='string')continue;
  const from=edge.predecessor_task_id.toLowerCase();
  const to=edge.successor_task_id.toLowerCase();
  const items=successors.get(from);
  if(items)items.push(to);
  else successors.set(from,[to]);
 }
 const origin=taskId.toLowerCase();
 const seen=new Set([origin]);
 const queue=[origin];
 for(let index=0;index<queue.length;index++){
  for(const successor of successors.get(queue[index])??[]){
   if(seen.has(successor))continue;
   seen.add(successor);
   queue.push(successor);
  }
 }
 return seen;
}

/** Existing edges can be removed or otherwise repaired, even in a historical cycle. */
export function introducesTaskDependencyCycle(
 taskId:string,desired:readonly TaskDependencyInput[],edges:readonly TaskDependencyEdge[],
){
 const origin=taskId.toLowerCase();
 const retained=new Set(edges.flatMap(edge=>typeof edge.successor_task_id==='string'&&edge.successor_task_id.toLowerCase()===origin
  &&typeof edge.predecessor_task_id==='string'?[edge.predecessor_task_id.toLowerCase()]:[]));
 const rejected=taskDependencyCycleCandidates(taskId,edges);
 return desired.some(item=>{
  const from=(typeof item==='string'?item:item.predecessor_task_id).toLowerCase();
  return !retained.has(from)&&rejected.has(from);
 });
}

type TaskDependencyCandidate={id?:unknown;organization_id?:unknown;project_id?:unknown;archived_at?:unknown};

export function taskDependencyAvailability<T extends TaskDependencyCandidate>(
 organizationId:string,projectId:string,taskId:string,tasks:readonly T[],predecessors:readonly string[],
){
 const matches=new Map<string,T[]>();
 for(const task of tasks){
  if(task.organization_id!==organizationId||task.project_id!==projectId||typeof task.id!=='string'||
    !uuid.test(task.id)||task.id.toLowerCase()===taskId.toLowerCase())continue;
  const key=task.id.toLowerCase();
  const found=matches.get(key);
  if(found)found.push(task);
  else matches.set(key,[task]);
 }
 const candidates=[...matches.values()].flatMap(found=>found.length===1&&!found[0].archived_at?found:[]);
 const available=new Set(candidates.map(task=>String(task.id).toLowerCase()));
 const unavailable=predecessors.filter(id=>!available.has(id.toLowerCase())).map(id=>{
  const found=matches.get(id.toLowerCase());
  return {id,archived:found?.length===1&&found[0].archived_at?found[0]:null};
 });
 return {candidates,unavailable,availablePredecessors:predecessors.filter(id=>available.has(id.toLowerCase()))};
}

export function taskDependencyBaseline(rows:readonly TaskDependencyBaseline[]):TaskDependencyBaseline[]{
 return rows.map(row=>({id:row.id,predecessor_task_id:row.predecessor_task_id,dependency_type:row.dependency_type,lag_days:row.lag_days,is_critical:row.is_critical})).sort((a,b)=>a.predecessor_task_id.localeCompare(b.predecessor_task_id));
}
/** Omit unchanged relations. Explicit edits carry only changed parameters, never
 * reset kept IDs, creation timestamps or unedited lag/type/criticality. */
export function taskDependencyPatch(initial:readonly TaskDependencyBaseline[],selected:readonly string[],edits:Record<string,TaskDependencyParameters>={}){
 const ids=[...new Set(selected)].sort(),old=initial.map(link=>link.predecessor_task_id).sort();
 let changed=ids.length!==old.length||ids.some((id,index)=>id!==old[index]);
 const dependencies:TaskDependencyInput[]=ids.map(id=>{
  const before=initial.find(link=>link.predecessor_task_id===id),patch:TaskDependencyParameters={};
  for(const key of ['dependency_type','lag_days','is_critical'] as const){const value=edits[id]?.[key];if(value!==undefined&&value!==(before?.[key]??({dependency_type:'FS',lag_days:0,is_critical:false}[key])))Object.assign(patch,{[key]:value});}
  if(Object.keys(patch).length){changed=true;return {predecessor_task_id:id,...patch};}return id;
 });
 return changed?{dependencies,expectedDependencies:taskDependencyBaseline(initial)}:{};
}
