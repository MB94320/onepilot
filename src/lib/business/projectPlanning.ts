/** CPM on canonical task dates. Calendar: Monday–Friday, no holiday calendar supplied.
 * Missing inputs and cycles are errors, never an invented one-day task or a green path.
 */
export type PlanningTask = Readonly<{id?: unknown; code?: unknown; wbs_code?: unknown; name?: unknown; status?: unknown; archived_at?: unknown; parent_task_id?: unknown; task_kind?: unknown; task_type?: unknown; start_date?: unknown; due_date?: unknown}>;
export type PlanningDependency = Readonly<{predecessor_task_id?: unknown; successor_task_id?: unknown; predecessor_id?: unknown; successor_id?: unknown; dependency_type?: unknown; lag_days?: unknown}>;
export type PlanningNode = {id: string; code: string; name: string; duration: number; predecessors: string[]; successors: string[]; earliestStart: number; earliestFinish: number; latestStart: number; latestFinish: number; float: number; critical: boolean; rank: number};
export type PlanningLink = {from: string; to: string; type: 'FS'|'SS'|'FF'|'SF'; lag: number; weight: number; critical: boolean};
export type PlanningNetwork = {nodes: PlanningNode[]; links: PlanningLink[]; projectDuration: number|null; error: string|null; excludedSummaries: number};
function date(value: unknown): number|null {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const time=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?time:null;
}

const terminalPlanningStatus=new Set(['done','completed','closed','cancelled','archived']);
export function planningOverdueTaskCount(tasks:readonly PlanningTask[],asOf:string):number {
 const cutOff=date(asOf);
 if(cutOff===null)throw new RangeError('A valid planning review date is required.');
 return tasks.filter(task=>{
  if(task.archived_at||terminalPlanningStatus.has(String(task.status).toLowerCase()))return false;
  const due=date(task.due_date);
  return due!==null&&due<cutOff;
 }).length;
}
export function canonicalDuration(task: PlanningTask): number|null {
 const start=date(task.start_date),end=date(task.due_date);
 if(['milestone','jalon'].includes(String(task.task_kind??task.task_type).toLowerCase()))return start!==null||end!==null?0:null;
 if(start===null||end===null||end<start||end-start>36600*86400000)return null;
 let days=0;for(let t=start;t<=end;t+=86400000){const weekday=new Date(t).getUTCDay();if(weekday!==0&&weekday!==6)days++;}
 return days>0?days:null;
}
export function planningSummaryTaskIds(tasks:readonly PlanningTask[]){
 const parentIds=new Set(tasks.map(task=>String(task.parent_task_id??'')).filter(Boolean));
 return new Set(tasks.filter(task=>task.id&&(String(task.task_kind??'').trim().toLowerCase()==='summary'||
  parentIds.has(String(task.id)))).map(task=>String(task.id)));
}

export function calculatePlanningNetwork(tasks: readonly PlanningTask[], dependencies: readonly PlanningDependency[]): PlanningNetwork {
 const active=tasks.filter(t=>!t.archived_at&&!['cancelled','archived'].includes(String(t.status).toLowerCase()));
 const allIds=new Set(tasks.map(t=>String(t.id))),activeIds=new Set(active.map(t=>String(t.id)));
 const summaries=new Set([...planningSummaryTaskIds(tasks)].filter(id=>activeIds.has(id)));
 const leaves=active.filter(t=>!summaries.has(String(t.id)));
 const fail=(error:string):PlanningNetwork=>({nodes:[],links:[],projectDuration:null,error,excludedSummaries:summaries.size});
 if(activeIds.size!==active.length||active.some(t=>!t.id))return fail('Références de tâches absentes ou dupliquées.');
 if(!leaves.length)return fail('Aucune activité datée à calculer.');
 const nodes=new Map<string,PlanningNode>();
 for(const task of leaves){const duration=canonicalDuration(task);if(duration===null)return fail('Dates de début/fin absentes ou incohérentes : compléter les activités avant de calculer le réseau.');const id=String(task.id);nodes.set(id,{id,code:String(task.code||task.wbs_code||'Tâche'),name:String(task.name||'Tâche'),duration,predecessors:[],successors:[],earliestStart:0,earliestFinish:0,latestStart:0,latestFinish:0,float:0,critical:false,rank:0});}
 const links:PlanningLink[]=[];const seen=new Set<string>();
 for(const dependency of dependencies){
  const from=String(dependency.predecessor_task_id??dependency.predecessor_id??''),to=String(dependency.successor_task_id??dependency.successor_id??'');
  if(!allIds.has(from)||!allIds.has(to))return fail('Une dépendance référence une tâche absente du périmètre chargé.');
  if(!activeIds.has(from)||!activeIds.has(to))continue;
  if(summaries.has(from)||summaries.has(to))return fail('Une dépendance porte sur un lot résumé : la préciser au niveau activité.');
  const type=String(dependency.dependency_type??'FS').toUpperCase(),lag=Number(dependency.lag_days??0);
  if(!['FS','SS','FF','SF'].includes(type)||!Number.isInteger(lag)||Math.abs(lag)>36600)return fail('Type de liaison ou décalage en jours ouvrés invalide.');
  const key=from+'\0'+to+'\0'+type;if(seen.has(key))return fail('Une dépendance est dupliquée.');seen.add(key);
  const p=nodes.get(from)!,s=nodes.get(to)!;
  const weight=type==='FS'?p.duration+lag:type==='SS'?lag:type==='FF'?p.duration+lag-s.duration:lag-s.duration;
  links.push({from,to,type:type as PlanningLink['type'],lag,weight,critical:false});p.successors.push(to);s.predecessors.push(from);
 }
 const indegree=new Map([...nodes].map(([id,n])=>[id,n.predecessors.length])),queue=[...nodes.keys()].filter(id=>indegree.get(id)===0),order:string[]=[];
 for(let cursor=0;cursor<queue.length;cursor++){const id=queue[cursor];order.push(id);for(const successor of nodes.get(id)!.successors){const remaining=indegree.get(successor)!-1;indegree.set(successor,remaining);if(remaining===0)queue.push(successor);}}
 if(order.length!==nodes.size)return fail('Cycle de dépendances détecté : aucun chemin critique ne peut être validé.');
 const incoming=new Map<string,PlanningLink[]>(),outgoing=new Map<string,PlanningLink[]>();
 for(const link of links){incoming.set(link.to,[...(incoming.get(link.to)??[]),link]);outgoing.set(link.from,[...(outgoing.get(link.from)??[]),link]);}
 let projectDuration=0;
 for(const id of order){const n=nodes.get(id)!;for(const l of incoming.get(id)??[]){const p=nodes.get(l.from)!;n.earliestStart=Math.max(n.earliestStart,p.earliestStart+l.weight);n.rank=Math.max(n.rank,p.rank+1);}n.earliestFinish=n.earliestStart+n.duration;projectDuration=Math.max(projectDuration,n.earliestFinish);}
 for(const id of [...order].reverse()){const n=nodes.get(id)!;n.latestStart=projectDuration-n.duration;for(const l of outgoing.get(id)??[])n.latestStart=Math.min(n.latestStart,nodes.get(l.to)!.latestStart-l.weight);n.latestFinish=n.latestStart+n.duration;n.float=n.latestStart-n.earliestStart;n.critical=n.float===0;}
 for(const l of links)l.critical=nodes.get(l.from)!.critical&&nodes.get(l.to)!.critical&&nodes.get(l.to)!.earliestStart===nodes.get(l.from)!.earliestStart+l.weight;
 return {nodes:order.map(id=>nodes.get(id)!),links,projectDuration,error:null,excludedSummaries:summaries.size};
}
