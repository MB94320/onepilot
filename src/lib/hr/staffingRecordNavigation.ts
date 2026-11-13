const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function staffingRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function staffingRecordUnavailable(reference:string,readSucceeded:boolean,visibleRecord:unknown){
 return Boolean(reference&&readSucceeded&&!visibleRecord);
}

type StaffingNeedReference={id:string;project_id:string};
const emptyStaffingSelection={staffingNeedId:'',staffingNeedScope:'',staffingAssignmentId:''};

export function staffingScopeSelection(previous:{projectId:string;employeeId:string},next:{projectId:string;employeeId:string}){
 if(previous.projectId!==next.projectId)return emptyStaffingSelection;
 return previous.employeeId!==next.employeeId?{staffingAssignmentId:''}:{};
}

export function staffingViewSelection(currentView:string,nextView:string,needScope:string){
 if(currentView===nextView)return {};
 return {...emptyStaffingSelection,staffingNeedId:currentView==='assignments'&&nextView==='needs'?staffingRecordId(needScope)??'':''};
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
 if(view==='needs')next.set('staffingNeedId',needId);
 if(view==='assignments')next.set('staffingNeedScope',needId);
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function visibleStaffingNeed<T extends StaffingNeedReference>(needs:readonly T[],needId:string|null,projectId:string|null){
 if(!needId||!projectId)return undefined;
 return needs.find(need=>staffingRecordId(need.id)===needId&&staffingRecordId(need.project_id)===projectId);
}
