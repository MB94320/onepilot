import {resourceSkillLevel,resourceSkillValidation} from './resourceSkills.ts';
import type {ResourceSkillCatalogRecord} from './resourceSkillCatalog.ts';
export type ResourceSkillObservation={id:string;employee_id:string;canonical_skill_id:string|null;updated_at:string;initial_level?:number|null;current_level?:number|null;level?:number|null;target_level?:number|null;self_assessed_level?:number|null;self_assessment_evidence?:string|null;self_assessed_at?:string|null;self_assessed_by?:string|null;validation_status?:string|null;validated_at?:string|null;validated_by_employee_id?:string|null;valid_until?:string|null;archived_at?:string|null;status?:string|null;evidence?:string|null};
export type ResourceSkillEdit={id:string;expected_updated_at:string|null;skillId:string;initial?:number;self?:number;target?:number|null;evidence?:string};
export type SkillTreeRow={id:string;kind:'chapter'|'subchapter'|'skill';label:string;chapter:string;subchapter?:string;skill?:ResourceSkillCatalogRecord;count:number};

export function resourceSkillHistorySource(selection:readonly string[],employeeId:string|undefined,index:ReadonlyMap<string,ResourceSkillObservation|null>){
 if(selection.length!==1||!selection[0]||!employeeId)return null;
 const matches=[...index.values()].filter(row=>row?.id===selection[0]&&row.employee_id===employeeId);
 return matches.length===1?matches[0]:null;
}
function groupSet(value:string){try{const parsed:unknown=JSON.parse(value);return new Set(Array.isArray(parsed)?parsed.filter((s):s is string=>typeof s==='string'):[]);}catch{return new Set<string>();}}
/** Store all-open as '*' and only closed exceptions after it. Expanding the
 * whole catalogue must not turn F5 into an oversized URL/header request. */
export function resourceSkillOpenGroups(value:string,keys:readonly string[]){
 if(value==='*')return new Set(keys);
 if(value.startsWith('!')){const closed=groupSet(value.slice(1));return new Set(keys.filter(key=>!closed.has(key)));}
 return groupSet(value);
}
export function resourceSkillToggleGroup(value:string,key:string){
 const inverted=value==='*'||value.startsWith('!'),items=groupSet(value==='*'?'[]':inverted?value.slice(1):value);
 if(items.has(key))items.delete(key);else items.add(key);
 return inverted?(items.size?'!'+JSON.stringify([...items]):'*'):JSON.stringify([...items]);
}
/** One hierarchy, independent of the resource/team/project projection. */
export function resourceSkillHierarchy(skills:readonly ResourceSkillCatalogRecord[],openChapters:ReadonlySet<string>,openSubchapters:ReadonlySet<string>,skillRanks?:ReadonlyMap<string,number>){
 const chapters=new Map<string,Map<string,ResourceSkillCatalogRecord[]>>();
 for(const skill of skills){const chapter=skill.family||'Non classé',sub=skill.category||'Non classé';if(!chapters.has(chapter))chapters.set(chapter,new Map());const group=chapters.get(chapter)!;group.set(sub,[...(group.get(sub)??[]),skill]);}
 const rows:SkillTreeRow[]=[];
 for(const [chapter,groups] of [...chapters].sort(([a],[b])=>a.localeCompare(b,'fr'))){
  rows.push({id:'chapter:'+chapter,kind:'chapter',label:chapter,chapter,count:[...groups.values()].reduce((n,items)=>n+items.length,0)});
  if(!openChapters.has(chapter))continue;
  for(const [sub,items] of [...groups].sort(([a],[b])=>a.localeCompare(b,'fr'))){
   const key=JSON.stringify([chapter,sub]);rows.push({id:'sub:'+key,kind:'subchapter',label:sub,chapter,subchapter:sub,count:items.length});
   if(openSubchapters.has(key))for(const skill of [...items].sort((a,b)=>{const left=skillRanks?.get(a.id)??Infinity,right=skillRanks?.get(b.id)??Infinity;return left===right?a.name.localeCompare(b.name,'fr'):left<right?-1:1;}))rows.push({id:skill.id,kind:'skill',label:skill.name,chapter,subchapter:sub,skill,count:1});
  }
 }
 return rows;
}
export function resourceSkillSelfLevel(row:ResourceSkillObservation|undefined|null){
 return resourceSkillLevel(row?.self_assessed_level)??(!resourceSkillValidation(row??{}).validated&&row?.validation_status==='declared'?resourceSkillLevel(row.current_level??row.level):null);
}
/** Same validation is used by the command and its inline cell presentation. */
export function resourceSkillBatchIssues(edit:ResourceSkillEdit,existing?:ResourceSkillObservation|null):Partial<Record<'reference'|'initial'|'self'|'target',string>>{
 const issues:Partial<Record<'reference'|'initial'|'self'|'target',string>>={};
 if(existing===null)return {reference:'Évaluations en conflit : faites vérifier la référence canonique.'};
 if(!existing&&resourceSkillLevel(edit.initial)===null)issues.initial='Renseignez un niveau initial explicite pour chaque nouvelle compétence.';
 if(!existing&&resourceSkillLevel(edit.self)===null)issues.self='Renseignez une déclaration N0 à N4 explicite pour chaque nouvelle compétence.';
 if(edit.self!==undefined&&resourceSkillLevel(edit.self)===null)issues.self='Choisissez un niveau N0 à N4.';
 if(edit.target!==undefined&&edit.target!==null&&resourceSkillLevel(edit.target)===null)issues.target='Choisissez une cible N0 à N4 ou Non renseigné.';
 if(edit.evidence!==undefined&&edit.self===undefined&&resourceSkillSelfLevel(existing)===null)issues.self='Un niveau déclaré explicite est nécessaire pour joindre une preuve de déclaration.';
 return issues;
}
/** New observations require an explicit initial level. Subsequent declarations
 * only touch self fields, preserving independent validation and its evidence. */
export function resourceSkillBatchCommand(edit:ResourceSkillEdit,existing?:ResourceSkillObservation|null){
 const issue=Object.values(resourceSkillBatchIssues(edit,existing))[0];if(issue)throw Error(issue);
 const values:Record<string,unknown>={};
 if(!existing)Object.assign(values,{canonical_skill_id:edit.skillId,initial_level:edit.initial,current_level:edit.initial,level:edit.initial,validation_status:'declared',status:'active'});
 if(edit.self!==undefined)values.self_assessed_level=edit.self;
 if(edit.target!==undefined)values.target_level=edit.target;
 if(edit.evidence!==undefined)values.self_assessment_evidence=edit.evidence.trim()||null;
 if(!Object.keys(values).length)throw Error('Aucune modification à enregistrer.');
 return {id:edit.id,expected_updated_at:edit.expected_updated_at,values};
}
