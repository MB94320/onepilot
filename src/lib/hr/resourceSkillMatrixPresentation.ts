import {resourceSkillLevel,resourceSkillGap,resourceSkillValidation} from './resourceSkills.ts';
export type ResourceSkillMatrixDimension='initial'|'current'|'target'|'required'|'gap';
export type ResourceSkillMatrixAssessment={id?:string;employee_id?:string|null;canonical_skill_id?:string|null;initial_level?:unknown;self_assessed_level?:unknown;current_level?:unknown;target_level?:unknown;validation_status?:string|null;validated_at?:string|null;validated_by_employee_id?:string|null;archived_at?:string|null;status?:string|null;valid_until?:string|null};
export type ResourceSkillNeed={id:string;project_id:string;title:string;staffing_status:string;start_date?:string|null;end_date?:string|null};
export type ResourceSkillNeedLink={staffing_need_id:string;canonical_skill_id:string|null;required_level:unknown};
export function resourceSkillRequirementDate(needs:readonly ResourceSkillNeed[],projectId='all',today=new Date().toISOString().slice(0,10),skillId?:string,links:readonly ResourceSkillNeedLink[]=[]){
 const relevant=skillId?new Set(links.filter(link=>link.canonical_skill_id===skillId).map(link=>link.staffing_need_id)):null;
 return needs.filter(n=>!['cancelled','closed','archived'].includes(n.staffing_status)&&(projectId==='all'||n.project_id===projectId)&&(!relevant||relevant.has(n.id))).reduce((date,n)=>n.end_date&&n.end_date>date?n.end_date:date,today);
}
/** Maximum explicit level required by the selected open staffing needs. These
 * are the existing canonical need/skill links, never a name-based taxonomy. */
export function resourceSkillRequirementLevels(needs:readonly ResourceSkillNeed[],links:readonly ResourceSkillNeedLink[],projectId='all'){
 const ids=new Set(needs.filter(n=>!['cancelled','closed','archived'].includes(n.staffing_status)&&(projectId==='all'||n.project_id===projectId)).map(n=>n.id));
 const result=new Map<string,number|null>();
 for(const link of links){if(!ids.has(link.staffing_need_id)||!link.canonical_skill_id)continue;const level=resourceSkillLevel(link.required_level),previous=result.get(link.canonical_skill_id);result.set(link.canonical_skill_id,level===null||previous===null?null:Math.max(previous??0,level));}
 return result;
}
/** Declared, expired and independently validated observations remain distinct.
 * An absent observation is never N0, and cannot assert a numeric staffing gap. */
export function resourceSkillMatrixCell(assessment:ResourceSkillMatrixAssessment|null|undefined,dimension:ResourceSkillMatrixDimension,required:number|null|undefined,conflict=false,asOf?:string){
 if(conflict)return {label:'Conflit d’évaluations',tone:'danger' as const,gap:null};
 const current=resourceSkillLevel(assessment?.current_level);
 const validated=!!assessment&&resourceSkillValidation(assessment,asOf).validated;
 const status=assessment&&resourceSkillValidation(assessment,asOf).label.startsWith('Expirée')?'expiré':assessment?.validation_status==='rejected'?'refusé':validated?'validé':'déclaré';
 const gap=validated?resourceSkillGap(current,required):null;
 if(dimension==='required')return {label:required===undefined?'Non requis':required===null?'Exigence non calculable':`N${required} requis`,tone:'info' as const,gap};
 if(dimension==='gap')return {label:required===undefined?'Non requis':gap===null?'Couverture non prouvée':gap>0?`${gap} niveau${gap>1?'x':''} manquant${gap>1?'s':''}`:'Exigence couverte',tone:gap===null?'neutral' as const:gap>0?'warning' as const:'success' as const,gap};
 const level=resourceSkillLevel(dimension==='initial'?assessment?.initial_level:dimension==='target'?assessment?.target_level:current);
 return {label:level===null?'Non renseigné':`N${level}${dimension==='current'?' · '+status:''}`,tone:dimension==='current'&&validated?'success' as const:assessment?.validation_status==='expired'?'warning' as const:'neutral' as const,gap};
}
