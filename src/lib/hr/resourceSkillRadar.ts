import {resourceSkillAssessmentIndex,resourceSkillGap,resourceSkillLevel,resourceSkillValidation} from './resourceSkills.ts';
import {resourceSkillRequirementDate,resourceSkillRequirementLevels,type ResourceSkillMatrixAssessment,type ResourceSkillNeed,type ResourceSkillNeedLink} from './resourceSkillMatrixPresentation.ts';
type Skill={id:string;name?:string;code?:string|null;family?:string|null;category?:string|null};
export type ResourceSkillRadarDimension='family'|'category'|'skill';

export function resourceSkillRadarView(preference:string,projectId:string,complete:boolean):'radar'|'bar'{
 return preference==='bar'||(preference==='auto'&&projectId!=='all'&&!complete)?'bar':'radar';
}

export function resourceSkillRadarProjectScope(projectId:string,needs:readonly ResourceSkillNeed[],requirementsAvailable:boolean){
 const projects=requirementsAvailable?[...new Set(needs.filter(need=>!['cancelled','closed','archived'].includes(need.staffing_status)&&need.project_id).map(need=>need.project_id))]:[];
 return {projects,available:projectId==='all'||projects.includes(projectId)};
}

export function resourceSkillRadarDrillDown(dimension:ResourceSkillRadarDimension,axis:string,chapter:string){
 if(!axis||dimension==='skill'||(dimension==='category'&&chapter==='all'))return null;
 return dimension==='family'?{radar_dimension:'category',radar_chapter:axis,radar_subchapter:'all',radar_page:'0',radar_detail:'1'}:
  {radar_dimension:'skill',radar_chapter:chapter,radar_subchapter:axis,radar_page:'0',radar_detail:'1'};
}
type Bucket={label:string;initial:number[];declared:number[];gap:number[];covered:number;current:number[];recorded:number[];target:number[];required:number[];observations:number;conflicts:number;unvalidated:number;unknownRequirements:number};
const mean=(values:readonly number[])=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100:null;

/** Descriptive means of known canonical observations, never a staffing coverage
 * score. Validation is examined at each skill's requirement horizon. Current,
 * target and required have separate source counts; missing is never N0. */
export function resourceSkillRadar({catalog,rows,needs,links,projectId='all',chapter='all',dimension='family',includeCatalog=false,population,asOf=new Date().toISOString().slice(0,10)}:{catalog:readonly Skill[];rows:readonly ResourceSkillMatrixAssessment[];needs:readonly ResourceSkillNeed[];links:readonly ResourceSkillNeedLink[];projectId?:string;chapter?:string;dimension?:'family'|'category'|'skill';includeCatalog?:boolean;population?:number;asOf?:string}){
 const skills=new Map(catalog.filter(s=>chapter==='all'||s.family===chapter).map(s=>[s.id,s]));
 const required=resourceSkillRequirementLevels(needs,links,projectId),index=resourceSkillAssessmentIndex(rows);
 const horizons=new Map<string,string>();
 const horizon=(id:string)=>{let date=horizons.get(id);if(!date){date=resourceSkillRequirementDate(needs,projectId,asOf,id,links);horizons.set(id,date);}return date;};
 const groups=new Map<string,Bucket>();
 const group=(skill:Skill)=>{const label=dimension==='skill'?(skill.code?[skill.code,skill.name].filter(Boolean).join(' · '):skill.name??skill.id):skill[dimension]||'Non renseigné';const key=dimension==='skill'?skill.id:label;let result=groups.get(key);if(!result){result={label,initial:[],declared:[],gap:[],covered:0,current:[],recorded:[],target:[],required:[],observations:0,conflicts:0,unvalidated:0,unknownRequirements:0};groups.set(key,result);}return result;};
 if(includeCatalog)for(const skill of skills.values())if(projectId==='all'||required.has(skill.id))group(skill);
 for(const [key,row] of index){
  const skillId=JSON.parse(key)[1] as string,skill=skills.get(skillId);
  if(!skill||(projectId!=='all'&&!required.has(skillId)))continue;
  const bucket=group(skill);bucket.observations++;
  if(!row){bucket.conflicts++;continue;}
  const current=resourceSkillLevel(row.current_level),target=resourceSkillLevel(row.target_level);
  const initial=resourceSkillLevel(row.initial_level);
  if(initial!==null)bucket.initial.push(initial);
  const declared=resourceSkillLevel(row.self_assessed_level);
  if(declared!==null)bucket.declared.push(declared);
  // Preserve the former recorded-level analysis as an explicitly separate
  // optional series; it never contributes to validated coverage.
  if(current!==null&&!['expired','rejected'].includes(row.validation_status??''))bucket.recorded.push(current);
  if(current!==null&&resourceSkillValidation(row,horizon(skillId)).validated){
   bucket.current.push(current);
   const gap=resourceSkillGap(current,required.get(skillId));
   if(gap!==null){bucket.gap.push(gap);if(gap===0)bucket.covered++;}
  }else bucket.unvalidated++;
  if(target!==null)bucket.target.push(target);
 }
 // A requirement belongs to a skill/need, not to every person in the cohort.
 // Count it once; do not inflate the requirement sample with team headcount.
 for(const [id,level] of required){const skill=skills.get(id);if(!skill)continue;const bucket=group(skill);if(level===null)bucket.unknownRequirements++;else bucket.required.push(level);}
 return [...groups].sort(([,a],[,b])=>a.label.localeCompare(b.label,'fr')).map(([id,b])=>({id,axis:b.label,initial:mean(b.initial),initialCount:b.initial.length,declared:mean(b.declared),declaredCount:b.declared.length,gap:mean(b.gap),comparable:b.gap.length,covered:b.covered,expected:population===undefined?null:population*b.required.length,coverage:b.gap.length&&population&&b.required.length?Math.round(b.covered/(population*b.required.length)*10000)/100:null,current:mean(b.current),recorded:mean(b.recorded),target:mean(b.target),required:mean(b.required),currentCount:b.current.length,recordedCount:b.recorded.length,targetCount:b.target.length,requiredCount:b.required.length,observations:b.observations,unvalidated:b.unvalidated,conflicts:b.conflicts,unknownRequirements:b.unknownRequirements}));
}

/** Choose a sourced default only when the user has not selected a series. */
export function resourceSkillRadarDefaultSeries<K extends string>(keys:readonly K[],rows:readonly Partial<Record<K,number|null>>[]):K|undefined {
 const counts=keys.map(key=>({key,axes:rows.filter(row=>typeof row[key]==='number'&&Number.isFinite(row[key])).length}));
 return counts.find(entry=>entry.axes>=3)?.key??counts.find(entry=>entry.axes>0)?.key??keys[0];
}


export function resourceSkillRadarDefaultComparison<K extends string>(
 anchor:K,options:readonly K[],rows:readonly Partial<Record<K,number|null>>[],
):readonly [K,K]|null{
 const measured=(row:Partial<Record<K,number|null>>,key:K)=>typeof row[key]==='number'&&Number.isFinite(row[key]);
 for(const option of options){
  if(option!==anchor&&rows.filter(row=>measured(row,anchor)&&measured(row,option)).length>=3)return [anchor,option];
 }
 return null;
}
