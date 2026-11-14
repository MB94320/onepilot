type ScopeArguments={p_tenant:string;p_project:string};
type ScopeResult={data:unknown;error:{code?:string;message:string}|null};
type Person={id:string;name:string};
type Task={id:string;name:string;startDate:string;dueDate:string;plannedHours:number;responsibleId?:string|null};
export type ProjectStaffingReferences={project:{id:string;code:string};people:Person[];tasks:Task[]};

/** Only absence of this precise capability may use the existing guarded read
 * contract. A denial, timeout or missing internal dependency never falls back. */
export async function readProjectResourceScope(rpc:(name:string,args:ScopeArguments)=>PromiseLike<ScopeResult>,tenantId:string,projectId:string){
 const args={p_tenant:tenantId,p_project:projectId},result=await rpc('p6_project_resource_scope',args);
 if(result.error?.code==='PGRST202'&&/function\s+(?:public\.)?p6_project_resource_scope\s*\(/i.test(result.error.message))return rpc('p6_project_record_detail',args);
 return result;
}

const readObject=(value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;

/** Limit the governance fallback to the same fields consumed by Staffing. */
export function projectStaffingReferences(result:ScopeResult,requestedProjectId:string) {
 if(result.error)return {kind:result.error.code==='42501'?'denied':'unavailable'} as const;
 const root=readObject(result.data);
 if(!root)return {kind:'unavailable'} as const;
 if(root.currentSnapshot===null)return {kind:'not-found'} as const;
 const snapshot=readObject(root.currentSnapshot),project=readObject(snapshot?.project);
 if(!snapshot||!project||typeof project.id!=='string'||typeof project.code!=='string'||!Array.isArray(snapshot.tasks)||!Array.isArray(root.people))return {kind:'unavailable'} as const;
 if(project.id!==requestedProjectId)return {kind:'not-found'} as const;
 const tasks:Task[]=[];
 for(const item of snapshot.tasks) {
  const task=readObject(item);
  if(!task||typeof task.id!=='string'||typeof task.name!=='string'||typeof task.plannedHours!=='number'||!Number.isFinite(task.plannedHours))return {kind:'unavailable'} as const;
  const {id,name,startDate,dueDate,plannedHours,responsibleId}=task;
  tasks.push({id,name,startDate:typeof startDate==='string'?startDate:'',dueDate:typeof dueDate==='string'?dueDate:'',plannedHours,...(typeof responsibleId==='string'||responsibleId===null?{responsibleId}:{})});
 }
 const people:Person[]=[];
 for(const item of root.people) {
  const person=readObject(item);
  if(!person||typeof person.id!=='string'||typeof person.name!=='string')return {kind:'unavailable'} as const;
  people.push({id:person.id,name:person.name});
 }
 const references:ProjectStaffingReferences={project:{id:project.id,code:project.code},tasks,people};
 return {kind:'available',references} as const;
}

export async function readProjectStaffingView<T>(referenceOnly:boolean,references:ProjectStaffingReferences,canWrite:boolean,readRegisters:()=>Promise<T>){
 const base={...references,canWrite};
 if(referenceOnly)return base;
 return {...base,...await readRegisters()};
}
