import {resourceAnalysisPeriod} from './resourceAnalysisPeriod.ts';
const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function staffingRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function staffingRecordUnavailable(reference:string,readSucceeded:boolean,visibleRecord:unknown){
 return Boolean(reference&&readSucceeded&&!visibleRecord);
}

type StaffingNeedReference={id:string;project_id:string};
type StaffingAssignmentReference=StaffingNeedReference&{employee_id:string;start_date:string;end_date:string};
const emptyStaffingSelection={staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:''};

export function staffingScopeSelection(previous:{projectId:string;employeeId:string},next:{projectId:string;employeeId:string}){
 if(previous.projectId!==next.projectId)return {...emptyStaffingSelection,capacityAssignmentId:''};
 return previous.employeeId!==next.employeeId?{staffingAssignmentId:'',capacityAssignmentId:''}:{};
}

export function staffingViewSelection(currentView:string,nextView:string,needScope:string){
 if(currentView===nextView)return {};
 return {...emptyStaffingSelection,capacityAssignmentId:'',staffingNeedId:currentView==='assignments'&&nextView==='needs'?staffingRecordId(needScope)??'':''};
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
 if(view==='needs')next.set('staffingNeedId',needId);
 if(view==='assignments')next.set('staffingNeedScope',needId);
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function visibleStaffingNeed<T extends StaffingNeedReference>(needs:readonly T[],needId:string|null,projectId:string|null){
 if(!needId||!projectId)return undefined;
 return needs.find(need=>staffingRecordId(need.id)===needId&&staffingRecordId(need.project_id)===projectId);
}

export function staffingAssignmentCapacityHref(orgId:string,assignment:StaffingAssignmentReference,search:URLSearchParams){
 const assignmentId=staffingRecordId(assignment.id),projectId=staffingRecordId(assignment.project_id),employeeId=staffingRecordId(assignment.employee_id);
 const {start_date:start,end_date:end}=assignment;
 if(!assignmentId||!projectId||!employeeId||resourceAnalysisPeriod({mode:'custom',today:start,offset:0,scale:'week',from:start,to:end}).error)return null;
 const next=new URLSearchParams(search);
 for(const key of ['staffingNeedId','staffingNeedScope','staffingAssignmentId','charge_client','charge_status','charge_site','charge_department','charge_search','charge_capacity_source'])next.delete(key);
 next.set('charge_view','employees');
 next.set('projectId',projectId);
 next.set('charge_resource',employeeId);
 next.set('charge_period','custom');
 next.set('charge_from',start);
 next.set('charge_to',end);
 next.set('charge_offset','0');
 next.set('charge_scale','week');
 next.set('capacityAssignmentId',assignmentId);
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function staffingCapacityReturnHref(orgId:string,assignment:StaffingAssignmentReference,search:URLSearchParams){
 const assignmentId=staffingRecordId(assignment.id);
 const projectId=staffingRecordId(assignment.project_id),employeeId=staffingRecordId(assignment.employee_id);
 if(!assignmentId||!projectId||!employeeId||staffingRecordId(search.get('capacityAssignmentId'))!==assignmentId||
    staffingRecordId(search.get('projectId'))!==projectId||staffingRecordId(search.get('charge_resource'))!==employeeId||
    search.get('charge_period')!=='custom'||search.get('charge_from')!==assignment.start_date||search.get('charge_to')!==assignment.end_date)return null;
 const next=new URLSearchParams(search);
 next.set('charge_view','assignments');
 next.set('staffingAssignmentId',assignmentId);
 next.delete('capacityAssignmentId');
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}
