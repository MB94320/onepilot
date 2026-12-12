import {resourceSkillLevel,resourceSkillGap,resourceSkillValidation} from './resourceSkills.ts';
export type ResourceSkillMatrixDimension='initial'|'declared'|'current'|'validated'|'target'|'required'|'gap';
export type ResourceSkillMatrixAssessment={id?:string;updated_at?:string|null;employee_id?:string|null;canonical_skill_id?:string|null;initial_level?:unknown;self_assessed_level?:unknown;current_level?:unknown;target_level?:unknown;validation_status?:string|null;validated_at?:string|null;validated_by_employee_id?:string|null;archived_at?:string|null;status?:string|null;valid_until?:string|null};
export type ResourceSkillNeed={id:string;project_id:string;title:string;staffing_status:string;start_date?:string|null;end_date?:string|null};
export type ResourceSkillNeedLink={staffing_need_id:string;canonical_skill_id:string|null;required_level:unknown};
export const resourceSkillNeedIsOpen=(need:ResourceSkillNeed)=>!['cancelled','closed','archived'].includes(need.staffing_status);
export function resourceSkillMatrixScope(
 scope:{matrix_project:string;matrix_dimension:string;matrix_gaps:string},
 needs:readonly ResourceSkillNeed[],
 available:boolean,
 fixedProjectId?:string,
){
 const openNeeds=available?needs.filter(need=>resourceSkillNeedIsOpen(need)&&need.project_id&&(!fixedProjectId||need.project_id===fixedProjectId)):[];
 const projects=[...new Set(openNeeds.map(need=>need.project_id))];
 const projectId=fixedProjectId??scope.matrix_project;
 const comparesRequirements=projectId!=='all'||scope.matrix_gaps!=='all'||['required','gap'].includes(scope.matrix_dimension);
 const state=!available&&comparesRequirements?'source-unavailable':!fixedProjectId&&projectId!=='all'&&!projects.includes(projectId)?'project-unavailable':'ready';
 return {openNeeds,projects,state} as const;
}
export function resourceSkillRequirementDate(needs:readonly ResourceSkillNeed[],projectId='all',today=new Date().toISOString().slice(0,10),skillId?:string,links:readonly ResourceSkillNeedLink[]=[]){
 const relevant=skillId?new Set(links.filter(link=>link.canonical_skill_id===skillId).map(link=>link.staffing_need_id)):null;
 return needs.filter(n=>resourceSkillNeedIsOpen(n)&&(projectId==='all'||n.project_id===projectId)&&(!relevant||relevant.has(n.id))).reduce((date,n)=>n.end_date&&n.end_date>date?n.end_date:date,today);
}
/** Maximum explicit level required by the selected open staffing needs. These
 * are the existing canonical need/skill links, never a name-based taxonomy. */
export function resourceSkillRequirementLevels(needs:readonly ResourceSkillNeed[],links:readonly ResourceSkillNeedLink[],projectId='all'){
 const ids=new Set(needs.filter(n=>resourceSkillNeedIsOpen(n)&&(projectId==='all'||n.project_id===projectId)).map(n=>n.id));
 const result=new Map<string,number|null>();
 for(const link of links){if(!ids.has(link.staffing_need_id)||!link.canonical_skill_id)continue;const level=resourceSkillLevel(link.required_level),previous=result.get(link.canonical_skill_id);result.set(link.canonical_skill_id,level===null||previous===null?null:Math.max(previous??0,level));}
 return result;
}
/** Declared, expired and independently validated observations remain distinct.
 * An absent observation is never N0, and cannot assert a numeric staffing gap. */
export function resourceSkillMatrixCell(assessment:ResourceSkillMatrixAssessment|null|undefined,dimension:ResourceSkillMatrixDimension,required:number|null|undefined,conflict=false,asOf?:string,locale:'fr'|'en'='fr',scopeFiltered=false){
 const en=locale==='en';
 if(conflict)return {label:en?'Conflicting assessments':'Conflit d’évaluations',tone:'danger' as const,gap:null};
 const current=resourceSkillLevel(assessment?.current_level);
 const validation=assessment?resourceSkillValidation(assessment,asOf):null;
 const validated=validation?.validated===true;
 const status=validation?.label.startsWith('Expirée')?(en?'expired':'expiré'):assessment?.validation_status==='rejected'?(en?'rejected':'refusé'):validated?(en?'validated':'validé'):assessment?.validation_status==='declared'?(en?'declared':'déclaré'):(en?'validation unproven':'validation non prouvée');
 const gap=validated?resourceSkillGap(current,required):null;
 if(dimension==='required')return {label:required===undefined?(en?'Not required':'Non requis'):required===null?(en?'Requirement unavailable':'Exigence non calculable'):(en?`N${required} required`:`N${required} requis`),tone:'info' as const,gap};
 if(dimension==='gap'&&assessment?.validation_status==='declared'&&current!==null&&required!=null){
  return {label:en?`N${current} declared / N${required} required · coverage unproven`:`N${current} déclaré / N${required} requis · couverture non prouvée`,tone:'neutral' as const,gap:null};
 }
 if(dimension==='gap')return {label:required===undefined?(en?'Not required':'Non requis'):gap===null?(en?'Coverage unproven':'Couverture non prouvée'):gap>0?(en?`${gap} level${gap===1?'':'s'} short`:`${gap} niveau${gap>1?'x':''} manquant${gap>1?'s':''}`):(en?'Requirement met':'Exigence couverte'),tone:gap===null?'neutral' as const:gap>0?'warning' as const:'success' as const,gap};
 if(assessment==null&&scopeFiltered)return {label:en?'Assessment not visible in this scope':'Évaluation non visible dans ce périmètre',tone:'neutral' as const,gap:null};
 const level=resourceSkillLevel(dimension==='initial'?assessment?.initial_level:dimension==='declared'?assessment?.self_assessed_level:
  dimension==='target'?assessment?.target_level:dimension==='validated'&&!validated?null:current);
 return {label:level===null?(en?'Not provided':'Non renseigné'):`N${level}${dimension==='current'?' · '+status:''}`,tone:dimension==='current'?validation?.tone??'neutral' as const:'neutral' as const,gap};
}

/** Coverage of the skills actually shown in a matrix column. An absent,
 * disputed, expired or declared observation never counts as competence. */
export function resourceSkillMatrixVersatility(
 skills: readonly {id:string;family?:string|null}[],
 employeeId:string,
 assessments:ReadonlyMap<string,ResourceSkillMatrixAssessment|null>,
 asOf:ReadonlyMap<string,string>,
){
 const uniqueSkills=new Map(skills.map(skill=>[skill.id,skill]));
 const families=new Set<string>();
 let assessed=0,proven=0;
 for(const skill of uniqueSkills.values()){
  const assessment=assessments.get(JSON.stringify([employeeId,skill.id]));
  if(!assessment)continue;
  const level=resourceSkillLevel(assessment.current_level);
  if(level===null||!resourceSkillValidation(assessment,asOf.get(skill.id)).validated)continue;
  assessed++;
  if(level===0)continue;
  proven++;
  if(skill.family?.trim())families.add(skill.family.trim());
 }
 return {proven,assessed,chapters:families.size,total:uniqueSkills.size};
}

/** Capacity to cover a skill within the displayed cohort. This qualifies
 * competence only; it neither checks availability nor assigns a replacement. */
export function resourceSkillMatrixTeamCoverage(
 skillId:string,
 employeeIds:readonly string[],
 assessments:ReadonlyMap<string,ResourceSkillMatrixAssessment|null>,
 required:number|null|undefined,
 asOf?:string,
){
 const people=new Set(employeeIds);
 const threshold=required===null?null:Math.max(1,required??1);
 let assessed=0,qualified=0;
 for(const employeeId of people){
  const row=assessments.get(JSON.stringify([employeeId,skillId]));
  if(!row||!resourceSkillValidation(row,asOf).validated)continue;
  const level=resourceSkillLevel(row.current_level);
  if(level===null)continue;
  assessed++;
  if(threshold!==null&&level>=threshold)qualified++;
 }
 return {
  total:people.size,assessed,threshold,
  qualified:threshold===null?null:qualified,
  relays:threshold===null?null:Math.max(qualified-1,0),
 };
}
