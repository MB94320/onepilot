import {projectPlanningTaskId} from './projectDetailNavigation.ts';

type Search=Pick<URLSearchParams,'getAll'>;
type Ref={id?:unknown;deliverable_id?:unknown;project_id?:unknown;organization_id?:unknown;archived_at?:unknown};
type Source='project'|'quality';
const sourceFilters={project:['q','scopeStatus','scopeFrom','scopeTo'],quality:['q','status']} as const;

function single(search:Search,key:string){
 const values=search.getAll(key);
 return values.length===1?values[0]:null;
}

export const projectRequirementSelection={projectRequirement:'',projectRequirementProject:''};

export function readProjectRequirementSelection(search:Search,project:unknown,initialId?:string){
 const recordValues=search.getAll('projectRequirement'),projectValues=search.getAll('projectRequirementProject');
 const requested=recordValues.length>0||projectValues.length>0;
 if(!requested)return {requested:Boolean(initialId),id:projectPlanningTaskId(initialId)};
 const id=projectPlanningTaskId(single(search,'projectRequirement')),projectId=projectPlanningTaskId(project);
 return {requested:true,id:projectId&&projectPlanningTaskId(single(search,'projectRequirementProject'))===projectId?id:null};
}

export function resolveProjectRequirement<T extends Ref>(id:string|null,rows:readonly T[]){
 if(!projectPlanningTaskId(id))return null;
 const matches=rows.filter(row=>projectPlanningTaskId(row.id)===id&&!row.archived_at);
 return matches.length===1?matches[0]:null;
}

export function resolveRequirementDeliverable<T extends Ref>(requirement:Ref,rows:readonly T[]){
 const id=projectPlanningTaskId(requirement.deliverable_id);
 if(!id)return null;
 const records=rows.filter(row=>projectPlanningTaskId(row.id)===id&&!row.archived_at);
 return records.length===1?records[0]:null;
}

function scopedFilters(source:Source,search:Search){
 const result=new URLSearchParams();
 for(const key of sourceFilters[source]){
  const value=single(search,key);
  if(value&&value.length<=120&&!/[\u0000-\u001f\u007f]/.test(value))result.set(key,value);
 }
 return result;
}

export function requirementDeliverableHref(org:string,project:unknown,requirement:Ref,deliverables:readonly Ref[],source:Source,origin:Search){
 const projectId=projectPlanningTaskId(project),requirementId=projectPlanningTaskId(requirement.id);
 const recordId=projectPlanningTaskId(resolveRequirementDeliverable(requirement,deliverables)?.id);
 if(!org||!projectId||!requirementId||!recordId||requirement.archived_at)return null;
 const query=new URLSearchParams({view:'pilotage',projectId,recordId,sourceRequirement:requirementId,sourceRequirementView:source});
 const filters=scopedFilters(source,origin).toString();
 if(filters)query.set('sourceRequirementScope',filters);
 return `/${encodeURIComponent(org)}/qualite/livrables?${query}`;
}

/** The cursor comes from the current Quality record, never a free-form return URL. */
export function requirementDeliveryOrigin(organizationId:string,deliverable:Ref,search:Search){
 const projectId=projectPlanningTaskId(deliverable.project_id),recordId=projectPlanningTaskId(deliverable.id);
 const requirementId=projectPlanningTaskId(single(search,'sourceRequirement')),source=single(search,'sourceRequirementView');
 if(!organizationId||deliverable.organization_id!==organizationId||deliverable.archived_at||!projectId||!recordId||!requirementId||
    (source!=='project'&&source!=='quality')||projectPlanningTaskId(single(search,'recordId'))!==recordId||
    projectPlanningTaskId(single(search,'projectId'))!==projectId)return null;
 const declaredProject=search.getAll('recordProjectId');
 if(declaredProject.length>1||(declaredProject.length===1&&projectPlanningTaskId(declaredProject[0])!==projectId))return null;
 const scope=single(search,'sourceRequirementScope');
 return {projectId,recordId,requirementId,source,filters:scope&&scope.length<=1600?scopedFilters(source,new URLSearchParams(scope)):new URLSearchParams()} as const;
}

export function requirementDeliveryReturnHref(org:string,origin:ReturnType<typeof requirementDeliveryOrigin>,requirements:readonly Ref[]){
 if(!org||!origin)return null;
 const requirement=resolveProjectRequirement(origin.requirementId,requirements);
 if(!requirement||projectPlanningTaskId(requirement.deliverable_id)!==origin.recordId)return null;
 const query=new URLSearchParams(origin.filters);
 query.set('projectRequirement',origin.requirementId);
 query.set('projectRequirementProject',origin.projectId);
 if(origin.source==='quality'){
  query.set('view','requirements');
  query.set('projectId',origin.projectId);
  return `/${encodeURIComponent(org)}/qualite?${query}`;
 }
 query.set('view','quality');
 return `/${encodeURIComponent(org)}/projects/${origin.projectId}?${query}`;
}
