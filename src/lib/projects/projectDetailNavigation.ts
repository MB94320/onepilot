import {readProjectRiskMatrixCell} from './projectRiskMatrixSelection.ts';

export const projectDetailViews=['cockpit','planning','team','quality','finance','access','architecture'] as const;
export type ProjectDetailView=typeof projectDetailViews[number];
export const projectQualityRecordTables=['project_risks','project_nonconformities','project_actions'] as const;
export type ProjectQualityRecordTable=typeof projectQualityRecordTables[number];
export const clearProjectQualitySelection={qualityTable:'',qualityRecord:'',qualityAction:''} as const;
const projectRecordIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function projectPlanningTaskId(value:unknown){
 return typeof value==='string'&&projectRecordIdPattern.test(value)?value.toLowerCase():null;
}

type ProjectPlanningDeliverable={id?:unknown;organization_id?:unknown;project_id?:unknown;task_id?:unknown;milestone_id?:unknown;archived_at?:unknown;code?:unknown;name?:unknown};
const planningReturnKeys=['q','scopeStatus','scopeFrom','scopeTo'] as const;
type ProjectTaskView='planning'|'architecture';
type SearchContext=Pick<URLSearchParams,'getAll'>;
const taskReturnKeys={
 planning:['ganttScale','ganttView','ganttDetails','ganttCritical'],
 architecture:['wbsView','wbsFilters'],
} as const;

function singleTaskSourceValue(search:SearchContext,key:string){
 const values=search.getAll(key);
 return values.length===1?values[0]:null;
}

function projectPlanningReturnQuery(search:SearchContext,view?:ProjectTaskView){
 const query=new URLSearchParams();
 for(const key of [...planningReturnKeys,...(view?taskReturnKeys[view]:[])]){
  const value=singleTaskSourceValue(search,key);
  if(value&&value.length<=(key==='wbsFilters'?1500:120)&&!/[\u0000-\u001f]/.test(value))query.set(key,value);
 }
 return query;
}

export function projectDetailReturnScope(search:SearchContext,view:ProjectDetailView){
 return projectPlanningReturnQuery(search,view==='planning'||view==='architecture'?view:undefined);
}

export function projectResourceProjectionHref(orgId:string,projectId:string,view:ProjectDetailView,search:SearchContext){
 const project=projectPlanningTaskId(projectId);
 if(!orgId||!project)return null;
 const scope=projectDetailReturnScope(search,view);
 scope.set('returnView',view);
 return `/${encodeURIComponent(orgId)}/projects/${project}/ressources?${scope}`;
}

export function projectResourceProjectionReturnHref(orgId:string,projectId:string,search:SearchContext){
 const project=projectPlanningTaskId(projectId);
 if(!orgId||!project)return null;
 const origin=singleTaskSourceValue(search,'returnView');
 const view=projectDetailViews.find(candidate=>candidate===origin);
 const scope=view?projectDetailReturnScope(search,view):new URLSearchParams();
 scope.set('view',view??'team');
 return `/${encodeURIComponent(orgId)}/projects/${project}?${scope}`;
}

/** Only live deliverables linked by their canonical task FK, in the same tenant and project. */
export function projectPlanningDeliverables<T extends ProjectPlanningDeliverable>(organizationId:string,projectId:string,task:unknown,deliverables:readonly T[]){
 const project=projectPlanningTaskId(projectId),taskId=projectPlanningTaskId(task);
 if(!organizationId||!project||!taskId)return [];
 return deliverables.filter(row=>row.organization_id===organizationId&&projectPlanningTaskId(row.project_id)===project&&projectPlanningTaskId(row.task_id)===taskId&&projectPlanningTaskId(row.id)&&!row.archived_at);
}

/** Live milestones reached through deliverables of the selected task. */
export function projectTaskMilestoneLinks<T extends {id?: unknown; organization_id?:unknown; project_id?:unknown; archived_at?:unknown}>(
 orgId:string, organizationId:string, projectId:string, task:unknown,
 deliverables:readonly ProjectPlanningDeliverable[], milestones:readonly T[], scope:SearchContext,
){
 const project=projectPlanningTaskId(projectId);
 if(!orgId||!project)return [];
 const candidates=new Set(projectPlanningDeliverables(organizationId,projectId,task,deliverables)
  .map(row=>projectPlanningTaskId(row.milestone_id)).filter(Boolean));
 const links=new Map<string,{row:T;href:string}>();
 for(const row of milestones){
  const id=projectPlanningTaskId(row.id);
  if(!id||!candidates.has(id)||row.organization_id!==organizationId||projectPlanningTaskId(row.project_id)!==project||row.archived_at)continue;
  const query=projectPlanningReturnQuery(scope,'planning');
  query.set('view','planning');
  query.set('planningMilestone',id);
  links.set(id,{row,href:`/${encodeURIComponent(orgId)}/projects/${project}?${query}`});
 }
 return [...links.values()];
}

export function projectPlanningDeliverableHref(orgId:string,row:ProjectPlanningDeliverable,scope:SearchContext,view:ProjectTaskView='planning'){
 const projectId=projectPlanningTaskId(row.project_id),recordId=projectPlanningTaskId(row.id),taskId=projectPlanningTaskId(row.task_id);
 if(!orgId||!projectId||!recordId||!taskId||row.archived_at)return null;
 const query=new URLSearchParams({view:'pilotage',projectId,recordId,sourcePlanningTask:taskId});
 if(view==='architecture')query.set('sourcePlanningView',view);
 const returnQuery=projectPlanningReturnQuery(scope,view).toString();
 if(returnQuery&&returnQuery.length<=1800)query.set('sourcePlanningScope',returnQuery);
 return `/${encodeURIComponent(orgId)}/qualite/livrables?${query}`;
}

export function readProjectDeliverableSelection(search:SearchContext){
 const values=search.getAll('projectDeliverable');
 return {requested:values.length>0,id:values.length===1?projectPlanningTaskId(values[0]):null};
}

export function resolveProjectDeliverable<T extends ProjectPlanningDeliverable>(organizationId:string,projectId:string,recordId:string|null,rows:readonly T[]){
 const project=projectPlanningTaskId(projectId);
 if(!organizationId||!project||!recordId)return null;
 const found=rows.filter(row=>row.organization_id===organizationId&&projectPlanningTaskId(row.project_id)===project&&projectPlanningTaskId(row.id)===recordId&&!row.archived_at);
 return found.length===1?found[0]:null;
}

export function projectDeliverableQualityHref(orgId:string,row:ProjectPlanningDeliverable,origin?:SearchContext,view:'quality'|'cockpit'|ProjectTaskView='quality'){
 const projectId=projectPlanningTaskId(row.project_id),recordId=projectPlanningTaskId(row.id);
 if(!orgId||!projectId||!recordId||row.archived_at)return null;
 const query=new URLSearchParams({view:'pilotage',projectId,recordId});
 if(origin){
  query.set('sourceProjectDeliverable',recordId);
  const planning=view==='planning'||view==='architecture';
  const scope=projectPlanningReturnQuery(origin,planning?view:undefined);
  if(view!=='quality')scope.set('view',view);
  if(planning){
   const task=projectPlanningTaskId(singleTaskSourceValue(origin,'planningTask'));
   const milestone=projectPlanningTaskId(singleTaskSourceValue(origin,'planningMilestone'));
   if(task&&task===projectPlanningTaskId(row.task_id))scope.set('planningTask',task);
   if(view==='planning'&&milestone&&milestone===projectPlanningTaskId(row.milestone_id))scope.set('planningMilestone',milestone);
  }
  const encoded=scope.toString();
  if(encoded&&encoded.length<=1800)query.set('sourceProjectDeliverableScope',encoded);
 }
 return `/${encodeURIComponent(orgId)}/qualite/livrables?${query}`;
}

export function projectDeliverableReturnHref(orgId:string,organizationId:string,record:ProjectPlanningDeliverable,project:{id:string}|undefined,origin:SearchContext){
 const projectId=projectPlanningTaskId(record.project_id),recordId=projectPlanningTaskId(record.id);
 if(!orgId||!organizationId||record.organization_id!==organizationId||record.archived_at||!recordId||!projectId||projectPlanningTaskId(project?.id)!==projectId)return null;
 if(projectPlanningTaskId(singleTaskSourceValue(origin,'sourceProjectDeliverable'))!==recordId||
    projectPlanningTaskId(singleTaskSourceValue(origin,'recordId'))!==recordId||
    projectPlanningTaskId(singleTaskSourceValue(origin,'projectId'))!==projectId)return null;
 const projectSelections=origin.getAll('recordProjectId');
 if(projectSelections.length>1||(projectSelections.length===1&&projectPlanningTaskId(projectSelections[0])!==projectId))return null;
 const query=new URLSearchParams({view:'quality',projectDeliverable:recordId});
 const scope=singleTaskSourceValue(origin,'sourceProjectDeliverableScope');
 if(scope&&scope.length<=1800){
  const params=new URLSearchParams(scope);
  const view=singleTaskSourceValue(params,'view');
  const task=projectPlanningTaskId(singleTaskSourceValue(params,'planningTask'));
  const milestone=projectPlanningTaskId(singleTaskSourceValue(params,'planningMilestone'));
  const sameTask=task&&task===projectPlanningTaskId(record.task_id);
  const sameMilestone=view==='planning'&&milestone&&milestone===projectPlanningTaskId(record.milestone_id);
  const planning=(view==='planning'||view==='architecture')&&(sameTask||sameMilestone)?view:undefined;
  if(view==='cockpit'||planning)query.set('view',planning??'cockpit');
  if(planning&&sameTask)query.set('planningTask',task);
  if(planning&&sameMilestone)query.set('planningMilestone',milestone);
  for(const [key,value] of projectPlanningReturnQuery(params,planning))query.set(key,value);
 }
 return `/${encodeURIComponent(orgId)}/projects/${projectId}?${query}`;
}

export function readProjectPlanningMilestone(search:SearchContext){
 const values=search.getAll('planningMilestone');
 return {requested:values.length>0,id:values.length===1?projectPlanningTaskId(values[0]):null};
}

export function projectMilestoneDeliverables<T extends ProjectPlanningDeliverable>(organizationId:string,projectId:string,milestoneId:string,deliverables:readonly T[]){
 const project=projectPlanningTaskId(projectId),id=projectPlanningTaskId(milestoneId);
 if(!organizationId||!project||!id)return [];
 return deliverables.filter(row=>row.organization_id===organizationId&&projectPlanningTaskId(row.project_id)===project&&projectPlanningTaskId(row.milestone_id)===id&&projectPlanningTaskId(row.id)&&!row.archived_at);
}

export function projectMilestoneDeliverableHref(orgId:string,row:ProjectPlanningDeliverable,scope:SearchContext){
 const projectId=projectPlanningTaskId(row.project_id),recordId=projectPlanningTaskId(row.id),milestoneId=projectPlanningTaskId(row.milestone_id);
 if(!orgId||!projectId||!recordId||!milestoneId||row.archived_at)return null;
 const query=new URLSearchParams({view:'pilotage',projectId,recordId,sourcePlanningMilestone:milestoneId});
 const returnQuery=projectPlanningReturnQuery(scope,'planning').toString();
 if(returnQuery&&returnQuery.length<=1800)query.set('sourcePlanningScope',returnQuery);
 return `/${encodeURIComponent(orgId)}/qualite/livrables?${query}`;
}

export function projectDeliverableMilestoneSource(orgId:string,deliverable:ProjectPlanningDeliverable,project:{id:string}|undefined,milestones:readonly {id:string;name:string}[]|null,origin:SearchContext){
 const projectId=projectPlanningTaskId(deliverable.project_id),milestoneId=projectPlanningTaskId(deliverable.milestone_id),recordId=projectPlanningTaskId(deliverable.id);
 if(!orgId||!projectId||projectId!==projectPlanningTaskId(project?.id)||!milestoneId||!recordId||deliverable.archived_at||
    projectPlanningTaskId(singleTaskSourceValue(origin,'sourcePlanningMilestone'))!==milestoneId||
    projectPlanningTaskId(singleTaskSourceValue(origin,'projectId'))!==projectId||
    projectPlanningTaskId(singleTaskSourceValue(origin,'recordId'))!==recordId)return null;
 const projectSelections=origin.getAll('recordProjectId');
 if(projectSelections.length>1||(projectSelections.length===1&&projectPlanningTaskId(projectSelections[0])!==projectId))return null;
 const matches=milestones?.filter(item=>projectPlanningTaskId(item.id)===milestoneId);
 if(matches?.length!==1)return null;
 const [milestone]=matches;
 const query=new URLSearchParams({view:'planning',planningMilestone:milestoneId});
 const returnQuery=singleTaskSourceValue(origin,'sourcePlanningScope');
 if(returnQuery&&returnQuery.length<=1800)for(const [key,value] of projectPlanningReturnQuery(new URLSearchParams(returnQuery),'planning'))query.set(key,value);
 return {name:milestone.name,href:`/${encodeURIComponent(orgId)}/projects/${projectId}?${query}`};
}

export function projectDeliverablePlanningSource(orgId:string,deliverable:{project_id?:unknown;task_id?:unknown},scope:{project?:{id:string};tasks:readonly {id:string;name:string}[]},origin?:SearchContext){
 if(deliverable.task_id==null||deliverable.task_id==='')return {kind:'not-linked'} as const;
 const projectId=typeof deliverable.project_id==='string'&&projectRecordIdPattern.test(deliverable.project_id)?deliverable.project_id.toLowerCase():null;
 const taskId=projectPlanningTaskId(deliverable.task_id);
 if(!projectId||projectId!==scope.project?.id||!taskId)return {kind:'unavailable'} as const;
 const task=scope.tasks.find(candidate=>candidate.id===taskId);
 if(!task)return {kind:'unavailable'} as const;
 const fromPlanning=Boolean(origin&&projectPlanningTaskId(singleTaskSourceValue(origin,'sourcePlanningTask'))===taskId);
 const view=fromPlanning&&origin&&singleTaskSourceValue(origin,'sourcePlanningView')==='architecture'?'architecture':'planning';
 const search=new URLSearchParams({view,planningTask:taskId});
 const returnQuery=origin&&singleTaskSourceValue(origin,'sourcePlanningScope');
 if(fromPlanning&&returnQuery&&returnQuery.length<=1800)for(const [key,value] of projectPlanningReturnQuery(new URLSearchParams(returnQuery),view))search.set(key,value);
 return {kind:'linked',name:task.name,href:`/${encodeURIComponent(orgId)}/projects/${projectId}?${search}`,...(fromPlanning?{fromPlanning:true as const}:{})} as const;
}
export function readProjectDetailContext(search:Pick<URLSearchParams,'get'|'getAll'>,fallback:ProjectDetailView='cockpit'){
 const requested=search.get('view');
 const requestedQualityTable=search.get('qualityTable');
 const qualityTable=projectQualityRecordTables.includes(requestedQualityTable as ProjectQualityRecordTable)?requestedQualityTable as ProjectQualityRecordTable:'';
 const qualityRecord=qualityTable?search.get('qualityRecord')??'':'';
 return {
  view:projectDetailViews.includes(requested as ProjectDetailView)?requested as ProjectDetailView:fallback,
  search:search.get('q')??'',status:search.get('scopeStatus')??'',from:search.get('scopeFrom')??'',to:search.get('scopeTo')??'',
  skillChapter:search.get('skillChapter')??'',skillSubchapter:search.get('skillSubchapter')??'',skillResource:search.get('skillResource')??'',skillLevel:search.get('skillLevel')??'',skillImportance:search.get('skillImportance')??'',
  qualityTable,qualityRecord,qualityAction:qualityRecord?search.get('qualityAction')??'':'',
  riskMatrixCell:readProjectRiskMatrixCell(search.get('riskExposure'),search.get('riskCell')),
  planningTask:singleTaskSourceValue(search,'planningTask')??'',
 };
}

export function projectDetailViewUpdate(view:ProjectDetailView):Record<string,string>{
 return {view,...(view==='quality'?{}:clearProjectQualitySelection),...(view==='planning'||view==='architecture'?{}:{planningTask:''}),...(view==='planning'?{}:{planningMilestone:''}),...(view==='quality'?{}:{projectDeliverable:''})};
}

/** A project risk cursor can only reopen a row in the same displayed risk register. */
export function projectQualityDetailSelection<T extends {id?:unknown}>(
 context:Pick<ReturnType<typeof readProjectDetailContext>,'view'|'qualityTable'|'qualityRecord'>,
 rows:readonly T[],
 riskRegister:readonly T[],
){
 if(context.view!=='quality'||!context.qualityTable||!context.qualityRecord)return {requested:false,row:null};
 const source=context.qualityTable==='project_risks'?riskRegister:rows;
 return {requested:true,row:source.find(row=>String(row.id)===context.qualityRecord)??null};
}
/** Preserve unrelated object links and context. No authentication or redirects. */
export function projectDetailQuery(current:URLSearchParams,updates:Record<string,string>){
 const next=new URLSearchParams(current);
 for(const [key,value] of Object.entries(updates)){if(value)next.set(key,value);else next.delete(key);}
 return next.toString();
}
