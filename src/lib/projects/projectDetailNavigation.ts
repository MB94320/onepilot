import {readProjectRiskMatrixCell} from './projectRiskMatrixSelection.ts';

export const projectDetailViews=['cockpit','planning','team','quality','finance','access','architecture'] as const;
export type ProjectDetailView=typeof projectDetailViews[number];
export const projectQualityRecordTables=['project_risks','project_nonconformities','project_actions'] as const;
export type ProjectQualityRecordTable=typeof projectQualityRecordTables[number];
const projectRecordIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function projectPlanningTaskId(value:unknown){
 return typeof value==='string'&&projectRecordIdPattern.test(value)?value.toLowerCase():null;
}

export function projectDeliverablePlanningSource(orgId:string,deliverable:{project_id?:unknown;task_id?:unknown},scope:{project?:{id:string};tasks:readonly {id:string;name:string}[]}){
 if(deliverable.task_id==null||deliverable.task_id==='')return {kind:'not-linked'} as const;
 const projectId=typeof deliverable.project_id==='string'&&projectRecordIdPattern.test(deliverable.project_id)?deliverable.project_id.toLowerCase():null;
 const taskId=projectPlanningTaskId(deliverable.task_id);
 if(!projectId||projectId!==scope.project?.id||!taskId)return {kind:'unavailable'} as const;
 const task=scope.tasks.find(candidate=>candidate.id===taskId);
 if(!task)return {kind:'unavailable'} as const;
 const search=new URLSearchParams({view:'planning',planningTask:taskId});
 return {kind:'linked',name:task.name,href:`/${encodeURIComponent(orgId)}/projects/${projectId}?${search}`} as const;
}
export function readProjectDetailContext(search:Pick<URLSearchParams,'get'>,fallback:ProjectDetailView='cockpit'){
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
  planningTask:search.get('planningTask')??'',
 };
}
/** Preserve unrelated object links and context. No authentication or redirects. */
export function projectDetailQuery(current:URLSearchParams,updates:Record<string,string>){
 const next=new URLSearchParams(current);
 for(const [key,value] of Object.entries(updates)){if(value)next.set(key,value);else next.delete(key);}
 return next.toString();
}
