import {resourceAnalysisPeriod} from './resourceAnalysisPeriod.ts';
const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function staffingRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function staffingRecordUnavailable(reference:string,readSucceeded:boolean,visibleRecord:unknown){
 return Boolean(reference&&readSucceeded&&!visibleRecord);
}

type StaffingNeedReference={id:string;project_id:string};
type StaffingAssignmentReference=StaffingNeedReference&{employee_id:string;start_date:string;end_date:string;staffing_need_id?:string|null};
type TimeAssignmentReference={id?:string|null;project_id:string;employee_id:string;start_date?:string|null;end_date?:string|null};
export const staffingTimeEligibleStatuses=['planned','confirmed','active'] as const;

export function staffingAssignmentTimeHref(orgId:string,assignment:StaffingAssignmentReference){
 const id=staffingRecordId(assignment.id),project=staffingRecordId(assignment.project_id),resource=staffingRecordId(assignment.employee_id);
 if(!id||!project||!resource||resourceAnalysisPeriod({mode:'custom',today:assignment.start_date,offset:0,scale:'week',from:assignment.start_date,to:assignment.end_date}).error)return null;
 const query=new URLSearchParams({tab:'entries',resource,project:`project:${project}`,timeAssignmentId:id,timeAssignmentFrom:assignment.start_date,timeAssignmentTo:assignment.end_date});
 return `/${encodeURIComponent(orgId)}/rh/temps-activites?${query}`;
}

export function staffingTimeContext(orgId:string,filters:{resource:string;project:string;timeAssignmentId:string;timeAssignmentFrom:string;timeAssignmentTo:string},assignments:readonly TimeAssignmentReference[]){
 const id=staffingRecordId(filters.timeAssignmentId);
 const employeeId=staffingRecordId(filters.resource);
 const projectId=filters.project.startsWith('project:')?staffingRecordId(filters.project.slice(8)):null;
 if(!id||!employeeId||!projectId)return null;
 const assignment=assignments.find(row=>row.id===id&&row.employee_id===employeeId&&row.project_id===projectId&&row.start_date===filters.timeAssignmentFrom&&row.end_date===filters.timeAssignmentTo);
 if(!assignment?.start_date||!assignment.end_date)return null;
 const {start_date:from,end_date:to}=assignment;
 if(resourceAnalysisPeriod({mode:'custom',today:from,offset:0,scale:'week',from,to}).error)return null;
 const params=new URLSearchParams({charge_view:'assignments',projectId,charge_resource:employeeId,charge_period:'custom',charge_from:from,charge_to:to,staffingAssignmentId:id});
 return {from,to,returnHref:`/${encodeURIComponent(orgId)}/rh/charge?${params}`};
}
const emptyStaffingSelection={staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:''};
const emptyCapacitySelection={capacityAssignmentId:'',capacityNeedId:''};

export function staffingScopeSelection(previous:{projectId:string;employeeId:string},next:{projectId:string;employeeId:string}){
 if(previous.projectId!==next.projectId)return {...emptyStaffingSelection,...emptyCapacitySelection};
 return previous.employeeId!==next.employeeId?{staffingAssignmentId:'',...emptyCapacitySelection}:{};
}

export function staffingViewSelection(currentView:string,nextView:string,needScope:string){
 if(currentView===nextView)return {};
 return {...emptyStaffingSelection,...emptyCapacitySelection,staffingNeedId:currentView==='assignments'&&nextView==='needs'?staffingRecordId(needScope)??'':''};
}

export function staffingNeedHref(orgId:string,need:StaffingNeedReference,view:'needs'|'assignments'|'employees',search:URLSearchParams){
 const needId=staffingRecordId(need.id);
 const projectId=staffingRecordId(need.project_id);
 if(!needId||!projectId)return null;
 const next=new URLSearchParams(search);
 next.set('charge_view',view);
 next.set('projectId',projectId);
 next.delete('staffingAssignmentId');
 next.delete('staffingNeedScope');
 next.delete('staffingNeedId');
 next.delete('capacityAssignmentId');
 next.delete('capacityNeedId');
 if(view==='needs')next.set('staffingNeedId',needId);
 if(view==='assignments')next.set('staffingNeedScope',needId);
 if(view==='employees'&&staffingRecordId(search.get('staffingNeedScope'))===needId)next.set('capacityNeedId',needId);
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function visibleStaffingNeed<T extends StaffingNeedReference>(needs:readonly T[],needId:string|null,projectId:string|null){
 if(!needId||!projectId)return undefined;
 const matches=needs.filter(need=>staffingRecordId(need.id)===needId);
 return matches.length===1&&staffingRecordId(matches[0].project_id)===projectId?matches[0]:undefined;
}

export function staffingAssignmentCapacityHref(orgId:string,assignment:StaffingAssignmentReference,search:URLSearchParams){
 const assignmentId=staffingRecordId(assignment.id),projectId=staffingRecordId(assignment.project_id),employeeId=staffingRecordId(assignment.employee_id);
 const {start_date:start,end_date:end}=assignment;
 if(!orgId||!assignmentId||!projectId||!employeeId||resourceAnalysisPeriod({mode:'custom',today:start,offset:0,scale:'week',from:start,to:end}).error)return null;
 const needScope=search.getAll('staffingNeedScope');
 const linkedNeed=staffingRecordId(assignment.staffing_need_id);
 const next=new URLSearchParams(search);
 for(const key of ['staffingNeedId','staffingNeedScope','staffingAssignmentId','capacityNeedId','charge_client','charge_status','charge_site','charge_department','charge_search','charge_capacity_source'])next.delete(key);
 next.set('charge_view','employees');
 next.set('projectId',projectId);
 next.set('charge_resource',employeeId);
 next.set('charge_period','custom');
 next.set('charge_from',start);
 next.set('charge_to',end);
 next.set('charge_offset','0');
 next.set('charge_scale','week');
 next.set('capacityAssignmentId',assignmentId);
 if(needScope.length===1&&linkedNeed&&staffingRecordId(needScope[0])===linkedNeed)next.set('capacityNeedId',linkedNeed);
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function staffingCapacityReturnHref(orgId:string,assignment:StaffingAssignmentReference,search:URLSearchParams,needs:readonly StaffingNeedReference[]=[]){
 const assignmentId=staffingRecordId(assignment.id);
 const projectId=staffingRecordId(assignment.project_id),employeeId=staffingRecordId(assignment.employee_id);
 const scopeKeys=['charge_view','capacityAssignmentId','projectId','charge_resource','charge_period','charge_from','charge_to'];
 const offset=search.getAll('charge_offset');
 if(!orgId||!assignmentId||!projectId||!employeeId||scopeKeys.some(key=>search.getAll(key).length!==1)||
    offset.length>1||(offset.length===1&&offset[0]!=='0')||
    search.get('charge_view')!=='employees'||staffingRecordId(search.get('capacityAssignmentId'))!==assignmentId||
    staffingRecordId(search.get('projectId'))!==projectId||staffingRecordId(search.get('charge_resource'))!==employeeId||
    search.get('charge_period')!=='custom'||search.get('charge_from')!==assignment.start_date||search.get('charge_to')!==assignment.end_date)return null;
 const needScope=search.getAll('capacityNeedId');
 const needId=staffingRecordId(needScope[0]);
 if(needScope.length>0&&(needScope.length!==1||needId!==staffingRecordId(assignment.staffing_need_id)||!visibleStaffingNeed(needs,needId,projectId)))return null;
 const next=new URLSearchParams(search);
 next.set('charge_view','assignments');
 next.set('staffingAssignmentId',assignmentId);
 next.delete('capacityAssignmentId');
 next.delete('capacityNeedId');
 next.delete('staffingNeedScope');
 if(needId)next.set('staffingNeedScope',needId);
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function staffingNeedCapacityReturnHref(orgId:string,needs:readonly StaffingNeedReference[],search:URLSearchParams){
 if(!orgId||search.getAll('charge_view').length!==1||search.get('charge_view')!=='employees'||search.has('capacityAssignmentId')||search.getAll('capacityNeedId').length!==1||search.getAll('projectId').length!==1)return null;
 const need=visibleStaffingNeed(needs,staffingRecordId(search.get('capacityNeedId')),staffingRecordId(search.get('projectId')));
 return need?staffingNeedHref(orgId,need,'assignments',search):null;
}
