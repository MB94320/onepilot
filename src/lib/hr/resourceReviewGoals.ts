export const resourceDevelopmentMethods={tutoring:'Tutorat',mentoring:'Mentorat',documentation:'Documentation',shadowing:'Observation en situation',pair_working:'Travail en binôme',internal_training:'Formation interne',external_training:'Formation externe',practice:'Mise en pratique',reassessment:'Réévaluation',other_resource:'Appui d’une autre ressource'} as const;
export type ResourceReviewGoal={id:string;kind:'objective'|'development'|'mobility';title:string;expected_result:string;indicator:string;target_value:number|null;unit:string;start_date:string;due_date:string;owner_employee_id:string|null;project_id:string|null;skill_id:string|null;action_id:string|null;method:keyof typeof resourceDevelopmentMethods|null};
export const resourceReviewGoalKinds={objective:'Objectif',development:'Développement',mobility:'Mobilité'} as const;
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const date=(value:string)=>!value||/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
export function resourceReviewGoals(value:unknown):ResourceReviewGoal[]{
 const raw=object(value).structured_goals;
 if(raw===undefined||raw===null)return [];
 if(!Array.isArray(raw))throw Error('Les objectifs structurés ne sont pas lisibles. Rechargez la fiche avant modification.');
 return raw as ResourceReviewGoal[];
}
/** Proposed outcomes are not actuals or Actions. Agreement comes from the
 * existing manager attestation; execution stays in the canonical Action. */
export function resourceReviewGoalsError(goals:readonly ResourceReviewGoal[]){
 if(goals.length>100)return 'Limitez la préparation à 100 objectifs ou axes.';
 const ids=new Set<string>();
 for(const row of goals){
  if(!row||!uuid.test(row.id)||ids.has(row.id))return 'Une référence d’objectif est invalide ou dupliquée.';ids.add(row.id);
  if(!Object.hasOwn(resourceReviewGoalKinds,row.kind)||typeof row.title!=='string'||!row.title.trim()||row.title.length>300||typeof row.expected_result!=='string'||!row.expected_result.trim()||row.expected_result.length>4000||typeof row.indicator!=='string'||row.indicator.length>1000||typeof row.unit!=='string'||row.unit.length>40)return 'Renseignez un titre et un résultat attendu dans les limites indiquées.';
  if(row.target_value!==null&&(!Number.isFinite(row.target_value)||!row.unit.trim()))return 'Une cible chiffrée nécessite une valeur finie et une unité explicite.';
  if(typeof row.start_date!=='string'||typeof row.due_date!=='string'||!date(row.start_date)||!date(row.due_date)||(row.start_date&&row.due_date&&row.start_date>row.due_date))return 'La période de l’objectif est invalide.';
  if([row.owner_employee_id,row.project_id,row.skill_id,row.action_id].some(id=>id!==null&&!uuid.test(id)))return 'Sélectionnez des références canoniques valides.';
  if((row.method!==null&&!Object.hasOwn(resourceDevelopmentMethods,row.method))||(row.kind==='development'&&!row.method))return 'Choisissez une méthode de développement.';
 }
 return null;
}
export function resourceReviewGoalsDetails(original:unknown,goals:readonly ResourceReviewGoal[],locked=false){
 const base=object(original);if(locked)return base;
 const error=resourceReviewGoalsError(goals);if(error)throw Error(error);
 if(!goals.length&&!Object.hasOwn(base,'structured_goals'))return base;
 return {...base,structured_goals:goals.map(row=>({...row}))};
}
