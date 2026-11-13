import {resourceSkillAssessmentIndex,resourceSkillValidation} from '../hr/resourceSkills.ts';
export type SkillAssessment = {
 id?:string; employee_id:string; skill_id?:string|null; canonical_skill_id?:string|null;
 level?:number|null; current_level?:number|null; validation_status?:string|null; updated_at?:string;
 validated_at?:string|null;validated_by_employee_id?:string|null;valid_until?:string|null;archived_at?:string|null;status?:string|null;
};
/** Never equate two UUIDs from different masters or infer a missing assessment as zero. */
export function canonicalAssessment(rows:readonly SkillAssessment[],employeeId:string,skillId:string){
 return resourceSkillAssessmentIndex(rows.filter(r=>r.employee_id===employeeId&&r.canonical_skill_id===skillId&&!['expired','rejected'].includes(r.validation_status??''))).get(JSON.stringify([employeeId,skillId]))??undefined;
}
export function assessmentLevel(row:SkillAssessment|undefined){
 const value=row?.current_level??row?.level;
 return value==null||!Number.isInteger(value)||value<0||value>4?null:value;
}
export function validatedAssessmentLevel(row:SkillAssessment|undefined,asOf?:string){
 return row&&resourceSkillValidation(row,asOf).validated?assessmentLevel(row):null;
}
export function skillPeopleCoverage(rows:readonly SkillAssessment[],people:readonly string[],skillId:string,requiredLevel:number,minimumPeople:number,validation?:{required:boolean;asOf?:string}){
 const levels=[...new Set(people)].map(id=>{const row=canonicalAssessment(rows,id,skillId);return validation?.required?validatedAssessmentLevel(row,validation.asOf):assessmentLevel(row);});
 const qualifying=levels.filter(level=>level!=null&&level>=requiredLevel).length;
 const unknown=levels.filter(level=>level==null).length;
 return {qualifying,unknown,percent:minimumPeople>0&&(!unknown||qualifying>=minimumPeople)?Math.min(100,qualifying/minimumPeople*100):null};
}
