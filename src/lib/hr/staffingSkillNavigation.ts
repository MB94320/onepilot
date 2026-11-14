import {staffingRecordId} from './staffingRecordNavigation.ts';
import {resourceSkillRequirementLevels,type ResourceSkillNeed,type ResourceSkillNeedLink} from './resourceSkillMatrixPresentation.ts';

type SkillReference={id:string};
type NeedReference={id:string};
type NeedSkillReference={staffing_need_id:string;canonical_skill_id:string|null};
type SkillProjectContext={view:'matrix'|'resource';projectId:string;resourceId?:string};

export function staffingSkillProjectContext(view:string,projectId:string,skillId:string,needs:readonly ResourceSkillNeed[],links:readonly ResourceSkillNeedLink[],resourceId?:string):SkillProjectContext|null {
 const project=staffingRecordId(projectId),skill=staffingRecordId(skillId);
 if((view!=='matrix'&&view!=='resource')||!project||!skill||!resourceSkillRequirementLevels(needs,links,project).has(skill))return null;
 const resource=view==='resource'?staffingRecordId(resourceId):null;
 return {view,projectId:project,...(resource?{resourceId:resource}:{})};
}

export function staffingSkillNeedsHref(orgId:string,skillId:string,context?:SkillProjectContext){
 const canonicalSkillId=staffingRecordId(skillId);
 if(!orgId||!canonicalSkillId)return null;
 const query=new URLSearchParams({charge_view:'needs',staffingSkillId:canonicalSkillId});
 const projectId=staffingRecordId(context?.projectId);
 if(projectId&&context){query.set('projectId',projectId);query.set('staffingSkillProject',projectId);query.set('staffingSkillView',context.view);}
 if(projectId&&context?.view==='resource'&&context.resourceId)query.set('staffingSkillResource',context.resourceId);
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}

export function staffingSkillCatalogueHref(orgId:string,skillId:string,context?:SkillProjectContext){
 const canonicalSkillId=staffingRecordId(skillId);
 if(!orgId||!canonicalSkillId)return null;
 const projectId=staffingRecordId(context?.projectId);
 const query=new URLSearchParams({tab:'library',library_view:projectId&&context?context.view:'catalog',library_skill:canonicalSkillId});
 if(projectId&&context)query.set(context.view==='matrix'?'matrix_project':'skill_project',projectId);
 if(projectId&&context?.view==='resource'&&context.resourceId)query.set('skill_resource',context.resourceId);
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
