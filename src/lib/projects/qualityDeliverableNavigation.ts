import {projectPlanningTaskId} from './projectDetailNavigation.ts';

type DeliverableRow={id?:unknown;project_id?:unknown;archived_at?:unknown};
type SearchContext=Pick<URLSearchParams,'getAll'>;

export function qualityDeliverableSelection(row?:DeliverableRow) {
 const recordId=projectPlanningTaskId(row?.id),recordProjectId=projectPlanningTaskId(row?.project_id);
 return recordId&&recordProjectId?{recordId,recordProjectId}:{recordId:'',recordProjectId:''};
}

/** The URL only selects a row from the current authorized and filtered register. */
export function resolveQualityDeliverable<T extends DeliverableRow>(selection:{recordId:string;recordProjectId:string;project:string},rows:readonly T[]) {
 const recordId=projectPlanningTaskId(selection.recordId);
 const projectId=projectPlanningTaskId(selection.recordProjectId||selection.project);
 const activeProject=selection.project?projectPlanningTaskId(selection.project):null;
 if(!recordId||!projectId||selection.project&&activeProject!==projectId)return null;
 return rows.find(row=>projectPlanningTaskId(row.id)===recordId&&projectPlanningTaskId(row.project_id)===projectId&&!row.archived_at)??null;
}

export function resolveProjectDeliveryControl<T extends DeliverableRow>(selection:{deliveryId:string;deliveryProjectId:string},rows:readonly T[]) {
 return resolveQualityDeliverable({recordId:selection.deliveryId,recordProjectId:selection.deliveryProjectId,project:''},rows);
}

function singleDeliveryValue(search:SearchContext,key:string) {
 const values=search.getAll(key);
 return values.length===1?values[0]:null;
}

export function readProjectDeliveryControlSelection(search:SearchContext) {
 const deliveryId=projectPlanningTaskId(singleDeliveryValue(search,'deliveryId'));
 const deliveryProjectId=projectPlanningTaskId(singleDeliveryValue(search,'deliveryProjectId'));
 if(!deliveryId||!deliveryProjectId||search.getAll('deliveryOrigin').length>1)return null;
 return {deliveryId,deliveryProjectId};
}

const qualityDeliveryScopeKeys=['q','status','sourcePlanningTask','sourcePlanningScope'] as const;

function qualityDeliveryScope(search:SearchContext,projectId:string,recordId:string) {
 const query=new URLSearchParams();
 if(projectPlanningTaskId(singleDeliveryValue(search,'projectId'))===projectId)query.set('projectId',projectId);
 if(query.has('projectId')&&projectPlanningTaskId(singleDeliveryValue(search,'sourceProjectDeliverable'))===recordId){
  query.set('sourceProjectDeliverable',recordId);
  const scope=singleDeliveryValue(search,'sourceProjectDeliverableScope');
  if(scope&&scope.length<=1800&&!/[\u0000-\u001f\u007f]/.test(scope))query.set('sourceProjectDeliverableScope',scope);
 }
 const milestoneId=projectPlanningTaskId(singleDeliveryValue(search,'sourcePlanningMilestone'));
 if(milestoneId)query.set('sourcePlanningMilestone',milestoneId);
 if(singleDeliveryValue(search,'sourcePlanningView')==='architecture')query.set('sourcePlanningView','architecture');
 for(const key of qualityDeliveryScopeKeys){
  const value=singleDeliveryValue(search,key);
  if(value&&value.length<=(key==='sourcePlanningScope'?1800:120)&&!/[\u0000-\u001f]/.test(value))query.set(key,value);
 }
 return query;
}

export function qualityDeliveryControlHref(orgId:string,record:DeliverableRow,controls:readonly DeliverableRow[],origin:SearchContext){
 const {recordId,recordProjectId}=qualityDeliverableSelection(record);
 const selection={deliveryId:recordId,deliveryProjectId:recordProjectId};
 if(!orgId||!resolveProjectDeliveryControl(selection,controls))return null;
 const query=new URLSearchParams({section:'deliveries',...selection,deliveryOrigin:'quality'});
 if(projectPlanningTaskId(singleDeliveryValue(origin,'recordId'))===recordId){
  const scope=qualityDeliveryScope(origin,recordProjectId,recordId).toString();
  if(scope)query.set('deliveryOriginScope',scope);
 }
 return `/${encodeURIComponent(orgId)}/projects/workflow?${query}`;
}

/** Only restore the recognized Quality register context. Its own read policy still applies. */
export function qualityDeliveryControlReturnHref(orgId:string,search:SearchContext){
 const selection=readProjectDeliveryControlSelection(search);
 if(!orgId||!selection||singleDeliveryValue(search,'deliveryOrigin')!=='quality')return null;
 const {deliveryId,deliveryProjectId}=selection;
 const query=new URLSearchParams({view:'pilotage',recordId:deliveryId,recordProjectId:deliveryProjectId});
 const rawScope=singleDeliveryValue(search,'deliveryOriginScope');
 if(rawScope&&rawScope.length<=8000)for(const [key,value] of qualityDeliveryScope(new URLSearchParams(rawScope),deliveryProjectId,deliveryId))query.set(key,value);
 return `/${encodeURIComponent(orgId)}/qualite/livrables?${query}`;
}
