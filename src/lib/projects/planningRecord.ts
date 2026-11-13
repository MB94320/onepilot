import {projectFieldOptions} from './projectFieldReferences.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function date(value:unknown){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const time=new Date(`${value}T00:00:00Z`);return Number.isFinite(time.getTime())&&time.toISOString().slice(0,10)===value;}
export function parsePlanningRecord(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_PLANNING_RECORD');
 const body=value as Record<string,unknown>;
 if(!['project_milestones','project_deliverables'].includes(String(body.table))||!uuid.test(String(body.recordId))||!body.patch||typeof body.patch!=='object'||Array.isArray(body.patch)||Object.keys(body).some(key=>!['table','recordId','patch'].includes(key)))throw Error('INVALID_PLANNING_RECORD');
 const patch=body.patch as Record<string,unknown>;
 const table=body.table as 'project_milestones'|'project_deliverables';
 const allowed=['code','name','description','planned_date','owner_employee_id',...(table==='project_milestones'?['forecast_date','milestone_type','critical']:['deliverable_type','acceptance_criteria','task_id','milestone_id'])];
 if(Object.keys(patch).some(key=>!allowed.includes(key))||!date(patch.planned_date)||typeof patch.code!=='string'||!patch.code.trim()||patch.code.length>100||typeof patch.name!=='string'||!patch.name.trim()||patch.name.length>300)throw Error('INVALID_PLANNING_RECORD');
 if(patch.owner_employee_id!=null&&!uuid.test(String(patch.owner_employee_id)))throw Error('INVALID_PLANNING_OWNER');
 for(const key of ['task_id','milestone_id'])if(patch[key]!=null&&!uuid.test(String(patch[key])))throw Error('INVALID_PLANNING_REFERENCE');
 if(patch.forecast_date!=null&&!date(patch.forecast_date))throw Error('INVALID_PLANNING_DATE');
 if(patch.critical!=null&&typeof patch.critical!=='boolean')throw Error('INVALID_PLANNING_RECORD');
 for(const key of ['description','milestone_type','deliverable_type','acceptance_criteria'])if(patch[key]!=null&&(typeof patch[key]!=='string'||String(patch[key]).length>20000))throw Error('INVALID_PLANNING_RECORD');
 for(const key of ['milestone_type','deliverable_type'])if(patch[key]!=null&&projectFieldOptions(table,key)&&!projectFieldOptions(table,key)!.some(choice=>choice.value===patch[key]))throw Error('INVALID_GOVERNED_PLANNING_VALUE');
 if(table==='project_deliverables'&&(typeof patch.acceptance_criteria!=='string'||!patch.acceptance_criteria.trim()))throw Error('ACCEPTANCE_CRITERIA_REQUIRED');
 return {table,recordId:String(body.recordId),patch};
}
export async function createPlanningRecord(orgId:string,projectId:string,body:ReturnType<typeof parsePlanningRecord>){
 const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/mutations`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const result=await response.json();if(!response.ok)throw Error(result.error==='PLANNING_OWNER_SCOPE_MISMATCH'?'Choisissez un responsable autorisé dans la même organisation.':result.error==='PLANNING_REFERENCE_SCOPE_MISMATCH'?'La tâche ou le jalon doit appartenir à ce projet.':result.error==='PLANNING_DATE_OUTSIDE_PROJECT'?'La date doit rester dans la période du projet.':'Création non confirmée. Vérifiez les champs requis, les références et vos droits.');
}
