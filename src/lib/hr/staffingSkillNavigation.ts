import {staffingRecordId} from './staffingRecordNavigation.ts';
import {projectStaffingHref} from '../business/projectStaffingNavigation.ts';
import {projectDetailReturnScope,projectDetailViews} from '../projects/projectDetailNavigation.ts';
import {resourceSkillNeedIsOpen,resourceSkillRequirementLevels,type ResourceSkillNeed,type ResourceSkillNeedLink} from './resourceSkillMatrixPresentation.ts';

type SkillReference={id:string};
type NeedReference={id:string};
type NeedSkillReference={staffing_need_id:string;canonical_skill_id:string|null};
type SkillProjectContext={view:'matrix'|'resource';projectId:string;resourceId?:string};
type StaffingNeedContext={id:string;project_id:string};
type SkillSourceView='catalog'|'matrix'|'resource';
const needReturnKeys=['projectId','charge_search','charge_client','charge_status','charge_resource','charge_site','charge_department','charge_period','charge_from','charge_to','charge_offset','charge_scale','charge_unit','charge_horizon','charge_project_view','staffingSkillId'];
const sourceViewKeys:Record<SkillSourceView,readonly string[]>={
 catalog:['library_status','library_search','library_origin','table.rh-skill-catalog.search','table.rh-skill-catalog.sort','table.rh-skill-catalog.direction','table.rh-skill-catalog.filters'],
 matrix:['matrix_page','matrix_columns','matrix_dimension','matrix_job','matrix_project','matrix_gaps','library_status'],
 resource:['skill_resource','skill_scope','skill_project','skill_chapter','skill_search','skill_open_chapters','skill_open_subchapters','skill_page','skill_sort','skill_direction'],
};
const sourceFilterKeys=['search','status','resource','department','module','submodule','level','need','period','activity'];
export const staffingSkillSourceDefaults={staffingSkillReturn:'',staffingSkillProject:'',staffingSkillView:'',staffingSkillResource:'',staffingProjectResourceReturn:''};

function staffingSkillNeedQuery(need:StaffingNeedContext,search:URLSearchParams,links?:readonly NeedSkillReference[]) {
 const needId=staffingRecordId(need.id),projectId=staffingRecordId(need.project_id);
 if(!needId||!projectId)return null;
 const query=new URLSearchParams({charge_view:'needs',staffingNeedId:needId});
 for(const key of needReturnKeys){
  const values=search.getAll(key);
  if(values.length>1)return null;
  const [value]=values;
  if(value&&value.length<=128&&query.toString().length<2100)query.set(key,value);
 }
 const scope=query.get('projectId');
 if(scope&&scope!=='all'&&staffingRecordId(scope)!==projectId)return null;
 const originSkill=staffingRecordId(query.get('staffingSkillId'));
 if(!originSkill||links&&!links.some(link=>staffingRecordId(link.staffing_need_id)===needId&&staffingRecordId(link.canonical_skill_id)===originSkill)){
  query.delete('staffingSkillId');
  return query;
 }
 const values=Object.keys(staffingSkillSourceDefaults).map(key=>search.getAll(key));
 if(values.some(value=>value.length>1))return query;
 const [[originReturn],[originProject],[originView],[originResource]]=values;
 const context=originView==='matrix'||originView==='resource'
  ?{view:originView,projectId,...(originResource?{resourceId:staffingRecordId(originResource)??undefined}:{})} satisfies SkillProjectContext
  :undefined;
 if(originProject||originView||originResource){
  if(!context||staffingRecordId(originProject)!==projectId||context.view==='matrix'&&originResource||originResource&&!context.resourceId)return query;
 }
 const sourceQuery=staffingSkillReturnQuery(originReturn!==undefined?[originReturn]:[],context);
 if(sourceQuery===null)return query;
 if(context){
  query.set('staffingSkillProject',context.projectId);
  query.set('staffingSkillView',context.view);
  if(context.resourceId)query.set('staffingSkillResource',context.resourceId);
 }
 if(sourceQuery)query.set('staffingSkillReturn',sourceQuery.toString());
 return query.toString().length<=4200?query:null;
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
 if(!orgId||!projectId||!canonicalSkillId||!back||back.length>4200)return null;
 const search=new URLSearchParams(back);
 if(search.getAll('staffingNeedId').length!==1)return null;
 const needId=staffingRecordId(search.get('staffingNeedId'));
 if(!needId||needs.filter(need=>staffingRecordId(need.id)===needId&&staffingRecordId(need.project_id)===projectId).length!==1)return null;
 if(!links.some(link=>staffingRecordId(link.staffing_need_id)===needId&&staffingRecordId(link.canonical_skill_id)===canonicalSkillId))return null;
 const query=staffingSkillNeedQuery({id:needId,project_id:projectId},search,links);
 return query?`/${encodeURIComponent(orgId)}/rh/charge?${query}`:null;
}

export function staffingSkillProjectContext(view:string,projectId:string,skillId:string,needs:readonly ResourceSkillNeed[],links:readonly ResourceSkillNeedLink[],resourceId?:string):SkillProjectContext|null {
 const project=staffingRecordId(projectId),skill=staffingRecordId(skillId);
 if((view!=='matrix'&&view!=='resource')||!project||!skill||!resourceSkillRequirementLevels(needs,links,project).has(skill))return null;
 const resource=view==='resource'?staffingRecordId(resourceId):null;
 return {view,projectId:project,...(resource?{resourceId:resource}:{})};
}

function staffingSkillSourceQuery(view:SkillSourceView,source:URLSearchParams,context?:SkillProjectContext){
 const result=new URLSearchParams({library_view:view});
 for(const key of [...sourceFilterKeys,...sourceViewKeys[view]]){
  const values=source.getAll(key);
  if(values.length>1)return null;
  const [value]=values;
  if(value){
   if(value.length>512)return null;
   result.set(key,value);
  }
 }
 if(view==='resource'&&result.has('skill_resource')){
  const resource=staffingRecordId(result.get('skill_resource'));
  if(!resource||(context&&context.resourceId!==resource))return null;
  result.set('skill_resource',resource);
 }
 if(view==='matrix'||view==='resource'){
  const projectKey=view==='matrix'?'matrix_project':'skill_project';
  const project=result.get(projectKey);
  if(project&&project!=='all'&&staffingRecordId(project)!==context?.projectId)return null;
  if(context)result.set(projectKey,context.projectId);
 }
 return result.toString().length<=2200?result:null;
}

export function staffingSkillNeedsHref(orgId:string,skillId:string,context?:SkillProjectContext,source?:{view:SkillSourceView;search:URLSearchParams}){
 const canonicalSkillId=staffingRecordId(skillId);
 if(!orgId||!canonicalSkillId)return null;
 const query=new URLSearchParams({charge_view:'needs',staffingSkillId:canonicalSkillId});
 const projectId=staffingRecordId(context?.projectId);
 if(projectId&&context){query.set('projectId',projectId);query.set('staffingSkillProject',projectId);query.set('staffingSkillView',context.view);}
 if(projectId&&context?.view==='resource'&&context.resourceId)query.set('staffingSkillResource',context.resourceId);
 if(source){
  const sourceQuery=staffingSkillSourceQuery(source.view,source.search,context);
  if(!sourceQuery)return null;
  query.set('staffingSkillReturn',sourceQuery.toString());
 }
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
}

/** Project projection can open only the current project's open, canonical requirements. */
export function projectSkillStaffingNeeds(orgId:string,projectId:string,skillId:string,needs:readonly ResourceSkillNeed[],links:readonly ResourceSkillNeedLink[],search=new URLSearchParams()){
 const project=staffingRecordId(projectId),skill=staffingRecordId(skillId);
 if(!project||!skill)return null;
 const requiredLevel=resourceSkillRequirementLevels(needs,links,project).get(skill);
 const href=projectStaffingHref(orgId,project,'needs');
 if(requiredLevel===undefined||!href)return null;
 const matchingNeeds=staffingNeedsSkillScope(
  needs.filter(need=>need.project_id===project&&resourceSkillNeedIsOpen(need)),
  links,[{id:skill}],skill,
 ).rows;
 const origin=projectResourceSkillScope(search);
 origin.set('project',project);
 origin.set('skill',skill);
 const params=new URLSearchParams({staffingSkillId:skill,staffingProjectResourceReturn:origin.toString()});
 const needId=matchingNeeds.length===1?staffingRecordId(matchingNeeds[0].id):null;
 if(needId)params.set('staffingNeedId',needId);
 return {href:href+'&'+params,requiredLevel};
}

function projectResourceSkillScope(search:Pick<URLSearchParams,'getAll'>){
 const views=search.getAll('returnView');
 const view=views.length===1?projectDetailViews.find(value=>value===views[0]):undefined;
 const params=view?projectDetailReturnScope(search,view):new URLSearchParams();
 if(view)params.set('returnView',view);
 for(const key of ['matrix_page','matrix_columns','matrix_dimension','matrix_job','matrix_gaps']){
  const values=search.getAll(key);
  if(values.length===1&&values[0].length<=120&&!/[\u0000-\u001f]/.test(values[0]))params.set(key,values[0]);
 }
 return params;
}

export function staffingProjectResourceReturnHref(orgId:string,projectId:string|undefined,skillId:string,search:Pick<URLSearchParams,'getAll'>,needs:readonly ResourceSkillNeed[],links:readonly ResourceSkillNeedLink[]){
 const project=staffingRecordId(projectId),skill=staffingRecordId(skillId);
 const source=search.getAll('staffingProjectResourceReturn');
 const scope=search.getAll('projectId');
 if(!orgId||!project||!skill||source.length!==1||source[0].length>3000||scope.length!==1||staffingRecordId(scope[0])!==project)return null;
 const origin=new URLSearchParams(source[0]);
 if(origin.getAll('project').length!==1||origin.get('project')!==project||
    origin.getAll('skill').length!==1||origin.get('skill')!==skill||
    !resourceSkillRequirementLevels(needs,links,project).has(skill))return null;
 const params=projectResourceSkillScope(origin);
 params.set('resource_projection','skills');
 params.set('resource_skill',skill);
 return `/${encodeURIComponent(orgId)}/projects/${project}/ressources?${params}`;
}

function staffingSkillReturnQuery(returnValues:readonly string[],context?:SkillProjectContext){
 if(!returnValues.length)return undefined;
 if(returnValues.length!==1||!returnValues[0]||returnValues[0].length>2500)return null;
 const source=new URLSearchParams(returnValues[0]);
 const views=source.getAll('library_view');
 const view=views[0] as SkillSourceView;
 if(views.length!==1||!Object.hasOwn(sourceViewKeys,view)||(context&&context.view!==view))return null;
 return staffingSkillSourceQuery(view,source,context);
}

export function staffingSkillCatalogueHref(orgId:string,skillId:string,context?:SkillProjectContext,returnValues:readonly string[]=[]){
 const canonicalSkillId=staffingRecordId(skillId);
 if(!orgId||!canonicalSkillId)return null;
 const projectId=staffingRecordId(context?.projectId);
 const query=new URLSearchParams({tab:'library',library_view:projectId&&context?context.view:'catalog',library_skill:canonicalSkillId});
 if(projectId&&context)query.set(context.view==='matrix'?'matrix_project':'skill_project',projectId);
 if(projectId&&context?.view==='resource'&&context.resourceId)query.set('skill_resource',context.resourceId);
 const sourceQuery=staffingSkillReturnQuery(returnValues,context);
 if(sourceQuery===null)return null;
 sourceQuery?.forEach((value,key)=>query.set(key,value));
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
