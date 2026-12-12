import type {ResourceSkillMatrixAssessment} from './resourceSkillMatrixPresentation.ts';

export const resourceSkillMatrixTargetLimit=128;

export type ResourceSkillMatrixTargetEdit={
 employee_id:string;
 assessment_id:string;
 expected_updated_at:string;
 target_level:number|null;
};

export function resourceSkillMatrixTargetCell(
 assessment:ResourceSkillMatrixAssessment|null|undefined,
 employeeId:string,
 authorized:ReadonlySet<string>,
) {
 if(!authorized.has(employeeId)||assessment?.employee_id!==employeeId||assessment.status!=='active'||
   assessment.archived_at||!assessment.id||!assessment.updated_at)return null;
 return {employee_id:employeeId,assessment_id:assessment.id,expected_updated_at:assessment.updated_at};
}

export function resourceSkillMatrixTargetsSaved(result:unknown,edits:readonly ResourceSkillMatrixTargetEdit[]) {
 if(!Array.isArray(result)||result.length!==edits.length)return false;
 const saved=new Set(result);
 return saved.size===edits.length&&edits.every(edit=>saved.has(edit.assessment_id));
}
