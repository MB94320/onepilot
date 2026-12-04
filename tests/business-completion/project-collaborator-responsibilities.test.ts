import assert from "node:assert/strict";
import test from "node:test";
import {projectCollaboratorResponsibilities} from "../../src/lib/projects/projectCollaboratorResponsibilities.ts";

const tenant="10000000-0000-4000-8000-000000000001";
const project="20000000-0000-4000-8000-000000000001";
const foreign="10000000-0000-4000-8000-000000000002";
const a={id:"employee-a",name:"Collaborateur de recette",salary:"private",department:"excluded"};
const b={id:"employee-b",name:"Autre collaborateur"};
const c={id:"employee-c",name:"Sans responsabilité"};
const task={id:"task-a",code:"ACT-001",name:"Qualifier la livraison",responsibleId:a.id};
const taskWithoutVisibleOwner={id:"task-b",code:"ACT-002",name:"Autre activité",responsibleId:"unlisted"};
const kom=(version:number,status:string,accountableId:string)=>({
 id:`30000000-0000-4000-8000-00000000000${version}`,
 organization_id:tenant,project_id:project,kind:"KOM",status,version,
 content:{raci:[
  {taskId:task.id,responsibleId:a.id,accountableId,consultedIds:[b.id,b.id],informedIds:["unlisted"]},
  {taskId:"historical-task",responsibleId:c.id,accountableId:c.id,consultedIds:[],informedIds:[]},
 ]},
});
const detail={
 projectRecordsV1:true,canWrite:false,canApprove:false,people:[a,b,c],
 currentSnapshot:{project:{id:project},tasks:[task,taskWithoutVisibleOwner]},
 versions:[kom(1,"VALIDATED",c.id),kom(2,"VALIDATED",a.id),kom(3,"DRAFT",c.id)],
};

test("the project view lists only visible collaborators with current WBS or validated KOM responsibilities",()=>{
 const projected=projectCollaboratorResponsibilities(detail,tenant,project);
 assert.deepEqual(projected?.people,[{id:a.id,name:a.name},b]);
 assert.deepEqual(projected?.rows.map(({collaborator,task,wbsResponsible,raciRoles,komVersion})=>
  ({collaborator,task,wbsResponsible,raciRoles,komVersion})),[
  {collaborator:a.name,task:"ACT-001 · Qualifier la livraison",wbsResponsible:true,raciRoles:["R","A"],komVersion:2},
  {collaborator:b.name,task:"ACT-001 · Qualifier la livraison",wbsResponsible:false,raciRoles:["C"],komVersion:2},
 ]);
 assert.doesNotMatch(JSON.stringify(projected),/salary|department|private|unlisted|historical-task/);
});

test("the project view cannot infer names when the current beneficiary receives no people",()=>{
 assert.deepEqual(projectCollaboratorResponsibilities({...detail,people:[]},tenant,project),{people:[],rows:[]});
 const withoutKom=projectCollaboratorResponsibilities({...detail,versions:detail.versions.slice(-1)},tenant,project);
 assert.deepEqual(withoutKom?.rows.map(row=>[row.personId,row.wbsResponsible,row.komVersion]),[[a.id,true,null]]);
 assert.equal(projectCollaboratorResponsibilities(detail,foreign,project),null);
 assert.equal(projectCollaboratorResponsibilities(detail,tenant,foreign),null);
 assert.equal(projectCollaboratorResponsibilities({...detail,people:[a,{...a,name:"Conflicting identity"}]},tenant,project),null);
});
