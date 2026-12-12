import {staffingNeedVersionAdvanced} from './staffingNeedReceipt.ts';

const decisions=['manager_validation_status','hr_validation_status','probation_validation_status'] as const;
const structure=['manager_employee_id','start_date','target_end_date','checklist_items'] as const;

export function resourceOnboardingChanges(before:Readonly<Record<string,unknown>>,after:Readonly<Record<string,unknown>>){
 const patch=Object.fromEntries(Object.entries(after).filter(([field,value])=>
  field!=='onboarding_decision_note'&&JSON.stringify(before[field])!==JSON.stringify(value)));
 const decisionChanged=decisions.some(field=>Object.hasOwn(patch,field));
 const structureChanged=structure.some(field=>Object.hasOwn(patch,field));
 const reason=typeof after.onboarding_decision_note==='string'?after.onboarding_decision_note.trim():'';
 if(decisionChanged)patch.onboarding_decision_note=reason||null;
 return {patch,decisionChanged,structureChanged,
  issue:decisionChanged?(structureChanged?'structure-changed':!reason?'reason-required':null):null};
}

export function resourceOnboardingDecisionConfirmed(
 identity:{organizationId:string;employeeId:string;id:string;expectedVersion:string|null},
 patch:Readonly<Record<string,unknown>>,
 row:Readonly<Record<string,unknown>>|null,
){
 const fields=decisions.filter(field=>Object.hasOwn(patch,field));
 return !!row&&fields.length>0&&row.organization_id===identity.organizationId&&row.employee_id===identity.employeeId
  &&row.id===identity.id&&identity.expectedVersion!==null&&typeof row.updated_at==='string'
  &&staffingNeedVersionAdvanced(identity.expectedVersion,row.updated_at)
  &&fields.every(field=>row[field]===patch[field])
  &&row.onboarding_decision_note===patch.onboarding_decision_note;
}
