import {projectFieldOptions} from './projectFieldReferences.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isPlanningDate(value:unknown):value is string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const parsed=new Date(`${value}T00:00:00Z`);
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}

export function planningDateOutsideProject(date:string,project:{start_date?:unknown;end_date?:unknown}){
 return isPlanningDate(project.start_date)&&date<project.start_date
  ||isPlanningDate(project.end_date)&&date>project.end_date;
}

export function milestoneDateIssue(patch:Record<string,unknown>){
 for(const field of ['planned_date','forecast_date','actual_date'] as const){
  if(!Object.hasOwn(patch,field))continue;
  const value=patch[field];
  if(field!=='planned_date'&&value===null)continue;
  if(!isPlanningDate(value))return field;
 }
 return undefined;
}
export function parsePlanningRecord(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_PLANNING_RECORD');
 const body=value as Record<string,unknown>;
 if(!['project_milestones','project_deliverables'].includes(String(body.table))||!uuid.test(String(body.recordId))||!body.patch||typeof body.patch!=='object'||Array.isArray(body.patch)||Object.keys(body).some(key=>!['table','recordId','patch'].includes(key)))throw Error('INVALID_PLANNING_RECORD');
 const patch=body.patch as Record<string,unknown>;
 const table=body.table as 'project_milestones'|'project_deliverables';
 const allowed=['code','name','description','planned_date','owner_employee_id',...(table==='project_milestones'?['forecast_date','milestone_type','critical']:['deliverable_type','acceptance_criteria','task_id','milestone_id'])];
 const validCode=typeof patch.code==='string'&&Boolean(patch.code.trim())&&patch.code.length<=100;
 const willAllocate=!Object.hasOwn(patch,'code')&&(table==='project_milestones'||Object.hasOwn(patch,'task_id'));
 if(Object.keys(patch).some(key=>!allowed.includes(key))||!isPlanningDate(patch.planned_date)||(!validCode&&!willAllocate)||typeof patch.name!=='string'||!patch.name.trim()||patch.name.length>300)throw Error('INVALID_PLANNING_RECORD');
 if(patch.owner_employee_id!=null&&!uuid.test(String(patch.owner_employee_id)))throw Error('INVALID_PLANNING_OWNER');
 for(const key of ['task_id','milestone_id'])if(patch[key]!=null&&!uuid.test(String(patch[key])))throw Error('INVALID_PLANNING_REFERENCE');
 if(patch.forecast_date!=null&&!isPlanningDate(patch.forecast_date))throw Error('INVALID_PLANNING_DATE');
 if(patch.critical!=null&&typeof patch.critical!=='boolean')throw Error('INVALID_PLANNING_RECORD');
 for(const key of ['description','milestone_type','deliverable_type','acceptance_criteria'])if(patch[key]!=null&&(typeof patch[key]!=='string'||String(patch[key]).length>20000))throw Error('INVALID_PLANNING_RECORD');
 for(const key of ['milestone_type','deliverable_type'])if(patch[key]!=null&&projectFieldOptions(table,key)&&!projectFieldOptions(table,key)!.some(choice=>choice.value===patch[key]))throw Error('INVALID_GOVERNED_PLANNING_VALUE');
 if(table==='project_deliverables'&&(typeof patch.acceptance_criteria!=='string'||!patch.acceptance_criteria.trim()))throw Error('ACCEPTANCE_CRITERIA_REQUIRED');
 if(table==='project_deliverables'&&willAllocate&&(typeof patch.task_id!=='string'||!uuid.test(patch.task_id)))throw Error('INVALID_PLANNING_REFERENCE');
 return {table,recordId:String(body.recordId),patch};
}
export type PlanningMilestoneDraft={
 name:string;description:string;planned_date:string;forecast_date:string;owner_employee_id:string;critical:boolean;
};
type MilestoneProject={start_date?:unknown;end_date?:unknown};

export function planningMilestoneDraftIssue(draft:PlanningMilestoneDraft,project:MilestoneProject,owners:readonly {id:string}[],canSave:boolean){
 if(!canSave)return 'PLANNING_CREATE_DENIED';
 if(!draft.name.trim()||draft.name.trim().length>300)return 'PLANNING_NAME_REQUIRED';
 if(!isPlanningDate(draft.planned_date)||draft.forecast_date&&!isPlanningDate(draft.forecast_date))return 'INVALID_PLANNING_DATE';
 if(planningDateOutsideProject(draft.planned_date,project))return 'PLANNING_DATE_OUTSIDE_PROJECT';
 if(draft.owner_employee_id&&owners.filter(owner=>owner.id===draft.owner_employee_id).length!==1)return 'PLANNING_OWNER_SCOPE_MISMATCH';
}

export function isPlanningMilestoneCode(value:unknown):value is string{
 return typeof value==='string'&&/^J-\d{4}-\d{3,}$/.test(value);
}

export function planningMilestoneCreation(recordId:string,draft:PlanningMilestoneDraft){
 return parsePlanningRecord({table:'project_milestones',recordId,patch:{
  ...draft,name:draft.name.trim(),description:draft.description.trim()||null,
  owner_employee_id:draft.owner_employee_id||null,forecast_date:draft.forecast_date||null,milestone_type:'delivery',
 }});
}

function planningCreatedReceipt(
 organizationId:string,projectId:string,attempt:ReturnType<typeof parsePlanningRecord>,row:Record<string,unknown>|null,
 isCode:(value:unknown)=>boolean,expectedCode?:string,
){
 return row&&row.id===attempt.recordId&&row.organization_id===organizationId&&row.project_id===projectId&&
  row.archived_at===null&&row.status==='planned'&&isCode(row.code)&&(!expectedCode||row.code===expectedCode)&&
  Object.entries(attempt.patch).every(([key,value])=>row[key]===value)?row:null;
}

export function planningMilestoneReceipt(organizationId:string,projectId:string,attempt:ReturnType<typeof planningMilestoneCreation>,row:Record<string,unknown>|null,expectedCode?:string){
 return attempt.table==='project_milestones'?planningCreatedReceipt(organizationId,projectId,attempt,row,isPlanningMilestoneCode,expectedCode):null;
}

/** Accept tenant-defined prefixes and historical references with wider counters. */
export function isPlanningDeliverableCode(value:unknown,year?:number):value is string{
 if(typeof value!=='string'||value.length>100||value.trim()!==value||/[\u0000-\u001f\u007f]/.test(value))return false;
 const number=value.match(/^.+-(\d{4})-\d+$/);
 return Boolean(number&&(year===undefined||Number(number[1])===year));
}

export function planningDeliverableReceipt(organizationId:string,projectId:string,attempt:ReturnType<typeof parsePlanningRecord>,row:Record<string,unknown>|null,expectedCode?:string){
 return attempt.table==='project_deliverables'?planningCreatedReceipt(organizationId,projectId,attempt,row,isPlanningDeliverableCode,expectedCode):null;
}

export type PlanningDeliverableChoice={id:string;name:string;due_date?:string|null;planned_date?:string|null;forecast_date?:string|null;assignee_employee_id?:string|null};
export type PlanningDeliverableDraft=ReturnType<typeof planningDeliverableDraft>;
type PlanningDeliverableReferenceLists={tasks:readonly PlanningDeliverableChoice[];milestones:readonly PlanningDeliverableChoice[];people:readonly PlanningDeliverableChoice[]};
type PlanningDeliverableReferences=PlanningDeliverableReferenceLists&{initialTaskId?:string;initialMilestoneId?:string;canSave:boolean};
type PlanningDeliverableSourceChange=Partial<Pick<PlanningDeliverableDraft,'task_id'|'milestone_id'>>;
export type PlanningDeliverableOverrides=Partial<Record<'planned_date'|'owner_employee_id',boolean>>;

function planningDeliverableChoice(choices:readonly PlanningDeliverableChoice[],id:string|undefined){
 if(!id)return undefined;
 const rows=choices.filter(choice=>choice.id===id);
 return rows.length===1?rows[0]:undefined;
}

export function planningDeliverableDraft(tasks:readonly PlanningDeliverableChoice[],milestones:readonly PlanningDeliverableChoice[],people:readonly PlanningDeliverableChoice[],taskId?:string,milestoneId?:string){
 const task=planningDeliverableChoice(tasks,taskId);
 const milestone=planningDeliverableChoice(milestones,milestoneId);
 const owner=planningDeliverableChoice(people,task?.assignee_employee_id??undefined);
 const plannedDate=[milestone?.forecast_date,milestone?.planned_date,task?.due_date]
  .find((value):value is string=>isPlanningDate(value));
 return {
  name:'',description:'',planned_date:plannedDate??'',
  task_id:task?.id??'',milestone_id:milestone?.id??'',owner_employee_id:owner?.id??'',acceptance_criteria:'',deliverable_type:'document',
 };
}

/** Recompute only defaults. Selecting a source leaves manually entered fields intact. */
export function planningDeliverableChangeSource(draft:PlanningDeliverableDraft,source:PlanningDeliverableSourceChange,refs:PlanningDeliverableReferenceLists,overrides:PlanningDeliverableOverrides){
 const taskId=source.task_id??draft.task_id,milestoneId=source.milestone_id??draft.milestone_id;
 const defaults=planningDeliverableDraft(refs.tasks,refs.milestones,refs.people,taskId,milestoneId);
 return {...draft,task_id:taskId,milestone_id:milestoneId,
  planned_date:overrides.planned_date?draft.planned_date:defaults.planned_date,
  owner_employee_id:overrides.owner_employee_id?draft.owner_employee_id:defaults.owner_employee_id};
}

export function planningDeliverableDraftIssue(draft:PlanningDeliverableDraft,references:PlanningDeliverableReferences){
 if(!references.canSave)return 'PLANNING_CREATE_DENIED';
 if(!planningDeliverableChoice(references.tasks,draft.task_id)||!!references.initialTaskId&&draft.task_id!==references.initialTaskId||
    !!draft.milestone_id&&!planningDeliverableChoice(references.milestones,draft.milestone_id)||!!references.initialMilestoneId&&draft.milestone_id!==references.initialMilestoneId)return 'PLANNING_REFERENCE_SCOPE_MISMATCH';
 if(draft.owner_employee_id&&!planningDeliverableChoice(references.people,draft.owner_employee_id))return 'PLANNING_OWNER_SCOPE_MISMATCH';
 if(!draft.name.trim()||draft.name.trim().length>300)return 'PLANNING_NAME_REQUIRED';
 if(!isPlanningDate(draft.planned_date))return 'INVALID_PLANNING_DATE';
 if(!draft.acceptance_criteria.trim())return 'ACCEPTANCE_CRITERIA_REQUIRED';
}

export function planningDeliverableCreation(recordId:string,draft:PlanningDeliverableDraft){
 return parsePlanningRecord({table:'project_deliverables',recordId,patch:{
  ...draft,name:draft.name.trim(),milestone_id:draft.milestone_id||null,owner_employee_id:draft.owner_employee_id||null,
 }});
}

export function planningRecordError(code:string,english=false){
 const labels:Record<string,[string,string]>={
  PLANNING_OWNER_SCOPE_MISMATCH:['Choisissez un responsable autorisé dans la même organisation.','Select an available owner in the same organization.'],
  PLANNING_REFERENCE_SCOPE_MISMATCH:['Choisissez une tâche ou un jalon disponible dans ce projet.','Select an available task or milestone in this project.'],
  PLANNING_DATE_OUTSIDE_PROJECT:['La date doit rester dans la période du projet.','The planned date must fall within the project dates.'],
  INVALID_PLANNING_DATE:['Renseignez une date planifiée valide.','Enter a valid planned date.'],
  PLANNING_NAME_REQUIRED:['Renseignez le nom du livrable.','Enter the deliverable name.'],
  ACCEPTANCE_CRITERIA_REQUIRED:['Renseignez les critères d’acceptation.','Enter the acceptance criteria.'],
  NUMBERING_LIMIT_REACHED:['Les 999 références de livrable de cette année ont été consommées.','All 999 deliverable references for this year have been used.'],
  PLANNING_REFERENCE_UNAVAILABLE:['La référence du livrable n’a pas pu être réservée.','The deliverable reference could not be reserved.'],
  PLANNING_CREATE_DENIED:['L’écriture de ce livrable n’est pas autorisée dans ce projet.','Writing this deliverable is not permitted for this project.'],
  PLANNING_IDEMPOTENCY_CONFLICT:['Un enregistrement avec cette identité existe déjà. Consultez le registre avant de créer un autre livrable.','A record with this identity already exists. Review the register before creating another deliverable.'],
  PLANNING_RESTORE_ATTEMPT:['Rétablissez les valeurs envoyées pour vérifier l’enregistrement de la tentative précédente.','Restore the submitted values to check whether the previous attempt was saved.'],
 };
 const fallback=['Création non confirmée. Réessayez avec ce formulaire pour conserver la même référence.','Creation could not be confirmed. Retry using this form to keep the same reference.'];
 return (Object.hasOwn(labels,code)?labels[code]:fallback)[english?1:0];
}

export class PlanningRecordError extends Error {
 readonly code:string;
 readonly uncertain:boolean;
 constructor(code:string,uncertain=false){super(planningRecordError(code));this.code=code;this.uncertain=uncertain;}
}

export async function createPlanningRecord(orgId:string,projectId:string,body:ReturnType<typeof parsePlanningRecord>,request:typeof fetch=fetch){
 let response:Response;
 try{
  response=await request(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/mutations`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 }catch{
  throw new PlanningRecordError('PLANNING_CREATE_UNCONFIRMED',true);
 }
 const result:unknown=await response.json().catch(()=>null);
 const data=result&&typeof result==='object'?result as Record<string,unknown>:{};
 if(!response.ok)throw new PlanningRecordError(typeof data.error==='string'?data.error:'PLANNING_CREATE_UNCONFIRMED',response.status===0||response.status===408||response.status>=500);
 if(data.ok!==true||data.recordId!==body.recordId)throw new PlanningRecordError('PLANNING_CREATE_UNCONFIRMED',true);
 if(!Object.hasOwn(body.patch,'code')){
  const isCode=body.table==='project_milestones'?isPlanningMilestoneCode:isPlanningDeliverableCode;
  if(!isCode(data.code))throw new PlanningRecordError('PLANNING_CREATE_UNCONFIRMED',true);
  return {recordId:body.recordId,code:data.code};
 }
 return {recordId:body.recordId};
}
