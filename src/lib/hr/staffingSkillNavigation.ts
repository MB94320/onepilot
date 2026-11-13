import {staffingRecordId} from './staffingRecordNavigation.ts';

type SkillReference={id:string};
type NeedReference={id:string};
type NeedSkillReference={staffing_need_id:string;canonical_skill_id:string|null};

export function staffingSkillNeedsHref(orgId:string,skillId:string){
 const canonicalSkillId=staffingRecordId(skillId);
 if(!canonicalSkillId)return null;
 const query=new URLSearchParams({charge_view:'needs',staffingSkillId:canonicalSkillId});
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}

export function staffingSkillCatalogueHref(orgId:string,skillId:string){
 const canonicalSkillId=staffingRecordId(skillId);
 if(!orgId||!canonicalSkillId)return null;
 const query=new URLSearchParams({tab:'library',library_view:'catalog',library_skill:canonicalSkillId});
 return '/'+encodeURIComponent(orgId)+'/rh/competences?'+query;
}

export function staffingNeedsSkillScope<T extends NeedReference,S extends SkillReference>(
 needs:readonly T[],
 links:readonly NeedSkillReference[],
 skills:readonly S[],
 requestedSkillId:string,
 requirementsAvailable=true,
){
 if(!requestedSkillId)return {skill:null as S|null,rows:[...needs],unavailable:false};
 const canonicalSkillId=staffingRecordId(requestedSkillId);
 const skill=canonicalSkillId?skills.find(row=>staffingRecordId(row.id)===canonicalSkillId)??null:null;
 if(!skill)return {skill:null as S|null,rows:[] as T[],unavailable:true};
 if(!requirementsAvailable)return {skill,rows:[] as T[],unavailable:true};
 const linkedNeeds=new Set(links.filter(link=>staffingRecordId(link.canonical_skill_id)===canonicalSkillId).map(link=>staffingRecordId(link.staffing_need_id)).filter(Boolean));
 return {skill,rows:needs.filter(need=>linkedNeeds.has(staffingRecordId(need.id))),unavailable:false};
}
