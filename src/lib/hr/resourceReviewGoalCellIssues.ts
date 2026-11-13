import type {ResourceReviewGoal} from './resourceReviewGoals.ts';
/** Cell messages for the existing Review validator. The parent and RPC remain
 * authoritative for the complete batch and reference/permission checks. */
export function resourceReviewGoalCellIssues(row: ResourceReviewGoal): Record<string, string> {
 const issues:Record<string,string>={};
 if(!row.title.trim()||row.title.length>300)issues.title='Renseignez un intitulé de 300 caractères maximum.';
 if(!row.expected_result.trim()||row.expected_result.length>4000)issues.expected_result='Renseignez le résultat attendu (4 000 caractères maximum).';
 if(row.target_value!==null&&!Number.isFinite(row.target_value))issues.target_value='La cible doit être un nombre fini.';
 if(row.target_value!==null&&!row.unit.trim())issues.unit='Une cible chiffrée nécessite une unité.';
 if(row.start_date&&row.due_date&&row.start_date>row.due_date)issues.due_date='L’échéance doit suivre le début prévu.';
 if(row.kind==='development'&&!row.method)issues.method='Choisissez une méthode de développement.';
 return issues;
}

/** Cancel one matrix without reordering proposals or discarding unsaved work
 * in the other matrix of the same Review form. */
export function resourceReviewGoalsCancel(current:readonly ResourceReviewGoal[], original:readonly ResourceReviewGoal[], kinds:readonly ResourceReviewGoal['kind'][]) {
 const currentById=new Map(current.map(row=>[row.id,row])),originalIds=new Set(original.map(row=>row.id));
 const restored=original.flatMap(row=>kinds.includes(row.kind)?[structuredClone(row)]:currentById.has(row.id)?[currentById.get(row.id)!]:[]);
 return [...restored,...current.filter(row=>!originalIds.has(row.id)&&!kinds.includes(row.kind))];
}
