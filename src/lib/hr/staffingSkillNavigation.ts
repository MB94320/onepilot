import {staffingRecordId} from './staffingRecordNavigation.ts';
import {resourceSkillRequirementLevels,type ResourceSkillNeed,type ResourceSkillNeedLink} from './resourceSkillMatrixPresentation.ts';

type SkillReference={id:string};
type NeedReference={id:string};
type NeedSkillReference={staffing_need_id:string;canonical_skill_id:string|null};
type SkillProjectContext={view:'matrix'|'resource';projectId:string;resourceId?:string};
type StaffingNeedContext={id:string;project_id:string};
const needReturnKeys=['projectId','charge_search','charge_client','charge_status','charge_resource','charge_site','charge_department','charge_period','charge_from','charge_to','charge_offset','charge_scale','charge_unit','charge_horizon','charge_project_view','staffingSkillId'];

function staffingSkillNeedQuery(need:StaffingNeedContext,search:URLSearchParams) {
 const needId=staffingRecordId(need.id),projectId=staffingRecordId(need.project_id);
 if(!needId||!projectId)return null;
 const query=new URLSearchParams({charge_view:'needs',staffingNeedId:needId});
 for(const key of needReturnKeys){
  const value=search.get(key);
  if(value&&value.length<=128&&query.toString().length<2100)query.set(key,value);
 }
 const scope=query.get('projectId');
 if(scope&&scope!=='all'&&staffingRecordId(scope)!==projectId)return null;
 return query;
}

export function staffingNeedSkillCatalogueHref(orgId:string,skillId:string,need:StaffingNeedContext,search:URLSearchParams){
 const canonicalSkillId=staffingRecordId(skillId),projectId=staffingRecordId(need.project_id),back=staffingSkillNeedQuery(need,search);
 if(!orgId||!canonicalSkillId||!projectId||!back)return null;
 const query=new URLSearchParams({tab:'library',library_view:'catalog',library_skill:canonicalSkillId,skillNeedProject:projectId,skillNeedReturn:back.toString()});
 return `/${encodeURIComponent(orgId)}/rh/competences?${query}`;
}

/** Only a currently visible need and its exact canonical requirement can supply the return. */
export function staffingNeedSkillReturnHref(orgId:string,skillId:string,project:string,back:string,needs:readonly StaffingNeedContext[],links:readonly NeedSkillReference[]) {
 const projectId=staffingRecordId(project),canonicalSkillId=staffingRecordId(skillId);
 if(!orgId||!projectId||!canonicalSkillId||!back||back.length>2600)return null;
 const search=new URLSearchParams(back);
 if(search.getAll('staffingNeedId').length!==1)return null;
 const needId=staffingRecordId(search.get('staffingNeedId'));
 if(!needId||!needs.some(need=>staffingRecordId(need.id)===needId&&staffingRecordId(need.project_id)===projectId))return null;
 if(!links.some(link=>staffingRecordId(link.staffing_need_id)===needId&&staffingRecordId(link.canonical_skill_id)===canonicalSkillId))return null;
 const query=staffingSkillNeedQuery({id:needId,project_id:projectId},search);
 return query?`/${encodeURIComponent(orgId)}/rh/charge?${query}`:null;
}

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
