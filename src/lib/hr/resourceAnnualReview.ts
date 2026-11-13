/** Generic sections extracted from the supplied annual-review structure.
 * No names, responses, ratings or signatures from the reference are fixtures.
 * This is an adapter over review_details, not a second evaluation/Skills engine. */
export const resourceAnnualReviewFields=[
 {key:'context',label:'Contexte de l’année',section:'annual'},
 {key:'perception',label:'Perception de l’année',section:'annual'},
 {key:'successes',label:'Réussites et contributions',section:'annual'},
 {key:'difficulties',label:'Difficultés et enseignements',section:'annual'},
 {key:'working_conditions',label:'Conditions de travail',section:'annual'},
 {key:'workload_wellbeing',label:'Charge et équilibre de travail',section:'annual'},
 {key:'work_arrangements',label:'Télétravail et aménagements souhaités',section:'annual'},
 {key:'skills_discussion',label:'Bilan des compétences',section:'development'},
 {key:'mobility',label:'Souhaits de mobilité et d’évolution',section:'development'},
 {key:'training_completed',label:'Formations réalisées et mise en pratique',section:'development'},
] as const;
export type ResourceAnnualReviewKey=typeof resourceAnnualReviewFields[number]['key'];
export type ResourceAnnualReviewValues=Record<ResourceAnnualReviewKey,string>;
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
export function resourceAnnualReviewValues(value:unknown):ResourceAnnualReviewValues{
 const source=object(object(value).annual_preparation);
 return Object.fromEntries(resourceAnnualReviewFields.map(field=>[field.key,typeof source[field.key]==='string'?source[field.key]:''])) as ResourceAnnualReviewValues;
}
export function resourceAnnualReviewDetails(original:unknown,values:ResourceAnnualReviewValues,preparationLocked=false):Record<string,unknown>{
 // Approval changes must preserve the exact submitted JSON, including absent
 // optional keys. The server rejects any alteration of protected preparation.
 if(preparationLocked)return object(original);
 if(resourceAnnualReviewFields.some(field=>typeof values[field.key]!=='string'||values[field.key].length>4000))throw Error('Une rubrique du bilan dépasse 4 000 caractères.');
 const base=object(original);
 // Keep unrelated historic sections. Neither self preparation nor this form
 // can manufacture a validation stamp or rewrite a validated Skill.
 return {...base,annual_preparation:{...object(base.annual_preparation),...Object.fromEntries(resourceAnnualReviewFields.map(field=>[field.key,values[field.key].trim()||null]))}};
}
