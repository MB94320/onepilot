type Row=Record<string,unknown>;
/** A read projection of the latest validated KOM, never a rewrite of its RACI. */
export function auditProjectRaci(detail:{versions?:Row[];people:{id:string;name:string}[]}){
 const version=detail.versions?.filter(v=>v.kind==='KOM'&&v.status==='VALIDATED').sort((a,b)=>Number(b.version)-Number(a.version))[0];
 if(!version)return null;
 const content=version.content as Row|undefined,snapshot=version.snapshot as Row|undefined;
 const tasks=Array.isArray(snapshot?.tasks)?snapshot.tasks as Row[]:[];
 const people=new Map(detail.people.map(p=>[p.id,p.name]));
 const label=(id:unknown)=>typeof id==='string'&&id?people.get(id)??'Ressource non accessible':'Non affecté';
 return {versionId:String(version.id),version:Number(version.version),kind:'KOM',rows:(Array.isArray(content?.raci)?content.raci as Row[]:[]).map(r=>{
  const task=tasks.find(t=>t.id===r.taskId);
  return {id:String(r.taskId),task:task?`${task.wbs||task.code} · ${task.name}`:'WBS non accessible',R:label(r.responsibleId),A:label(r.accountableId),C:Array.isArray(r.consultedIds)?r.consultedIds.map(label).join(', ')||'Non affecté':'Non affecté',I:Array.isArray(r.informedIds)?r.informedIds.map(label).join(', ')||'Non affecté':'Non affecté'};
 })};
}
