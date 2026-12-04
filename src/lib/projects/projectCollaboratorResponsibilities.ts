import {hasProjectRecordScope,type ProjectRecordContent} from "../business/projectGovernance.ts";

type Person={id:string;name:string};
type Task={id:string;code:string;name:string;responsibleId:string|null};
type Version={id:string;organization_id:string;project_id:string;kind:string;status:string;version:number;content:ProjectRecordContent};
type Detail={
 projectRecordsV1:boolean;canWrite:boolean;canApprove:boolean;people:Person[];
 currentSnapshot:{project:{id:string};tasks:Task[]};versions:Version[];
};
type Role="R"|"A"|"C"|"I";
export type ProjectCollaboratorResponsibility={
 id:string;personId:string;collaborator:string;task:string;
 wbsResponsible:boolean;raciRoles:Role[];komVersion:number|null;
};

/** Project responsibilities never manufacture a visible person or task from a historical record. */
export function projectCollaboratorResponsibilities(detail:Detail,organizationId:string,projectId:string){
 if(!hasProjectRecordScope(detail,organizationId,projectId)
   ||!Array.isArray(detail.people)||!Array.isArray(detail.currentSnapshot.tasks))return null;
 const people=new Map<string,Person>();
 const tasks=new Map<string,Task>();
 for(const person of detail.people){
  if(!person||typeof person.id!=="string"||!person.id||typeof person.name!=="string"||
    !person.name.trim()||people.has(person.id))return null;
  people.set(person.id,{id:person.id,name:person.name});
 }
 for(const task of detail.currentSnapshot.tasks){
  if(!task||typeof task.id!=="string"||!task.id||typeof task.code!=="string"||
    typeof task.name!=="string"||!task.name.trim()||tasks.has(task.id))return null;
  tasks.set(task.id,task);
 }

 const rows=new Map<string,ProjectCollaboratorResponsibility>();
 function record(task:Task,personId:unknown) {
  const person=typeof personId==="string"?people.get(personId):undefined;
  if(!person)return null;
  const id=JSON.stringify([task.id,person.id]);
  const existing=rows.get(id);
  if(existing)return existing;
  const row:ProjectCollaboratorResponsibility={id,personId:person.id,collaborator:person.name,
   task:task.code?`${task.code} · ${task.name}`:task.name,wbsResponsible:false,raciRoles:[],komVersion:null};
  rows.set(id,row);
  return row;
 }
 for(const task of tasks.values()){
  const row=record(task,task.responsibleId);
  if(row)row.wbsResponsible=true;
 }
 const [kom]=detail.versions.filter(version=>version.kind==="KOM"&&version.status==="VALIDATED"
   &&Number.isSafeInteger(version.version)&&version.version>0).sort((a,b)=>b.version-a.version);
 for(const entry of Array.isArray(kom?.content?.raci)?kom.content.raci:[]){
  const task=entry&&tasks.get(entry.taskId);
  if(!task)continue;
  const roles:readonly (readonly [Role,unknown[]])[]=[
   ["R",[entry.responsibleId]],["A",[entry.accountableId]],
   ["C",Array.isArray(entry.consultedIds)?entry.consultedIds:[]],["I",Array.isArray(entry.informedIds)?entry.informedIds:[]],
  ];
  for(const [role,ids] of roles)for(const id of ids){
   const row=record(task,id);
   if(row&&!row.raciRoles.includes(role)){
    row.raciRoles.push(role);
    row.komVersion=kom.version;
   }
  }
 }

 const responsibilities=[...rows.values()];
 const activePeople=new Set(responsibilities.map(row=>row.personId));
 return {people:[...people.values()].filter(person=>activePeople.has(person.id)),rows:responsibilities};
}
