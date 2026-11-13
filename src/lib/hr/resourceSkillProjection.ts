import {resourceSkillAssessmentIndex,resourceSkillValidation,resourceSkillLevel,resourceSkillGap} from './resourceSkills.ts';
export type ResourceSkillProjectionSource={id:string;employee_id:string;canonical_skill_id:string|null;initial_level?:unknown;self_assessed_level?:unknown;current_level?:unknown;level?:unknown;target_level?:unknown;validation_status?:string|null;validated_at?:string|null;validated_by_employee_id?:string|null;valid_until?:string|null;archived_at?:string|null;status?:string|null};
/** Read adapter only. Current/declared evidence is preserved separately from
 * an independently attested level and its gap. It reuses the canonical rules. */
export function resourceSkillReadProjection<T extends ResourceSkillProjectionSource>(rows:readonly T[],asOf:string){
 const index=resourceSkillAssessmentIndex(rows);
 return rows.map(row=>{
  const indexed=row.canonical_skill_id?index.get(JSON.stringify([row.employee_id,row.canonical_skill_id])):undefined;
  const validation=resourceSkillValidation(row,asOf),conflict=indexed===null;
  const validatedLevel=row.canonical_skill_id&&indexed?.id===row.id&&validation.validated?resourceSkillLevel(row.current_level??row.level):null;
  return {...row,initialLevel:resourceSkillLevel(row.initial_level),selfLevel:resourceSkillLevel(row.self_assessed_level),recordedLevel:resourceSkillLevel(row.current_level??row.level),validatedLevel,targetLevel:resourceSkillLevel(row.target_level),provenGap:resourceSkillGap(validatedLevel,row.target_level),validationLabel:conflict?'Évaluations concurrentes à clarifier':!row.canonical_skill_id?'Référence canonique absente':validation.label,validationTone:conflict?'warning' as const:!row.canonical_skill_id?'neutral' as const:validation.tone};
 });
}
