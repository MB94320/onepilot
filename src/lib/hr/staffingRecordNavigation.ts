import {resourceAnalysisPeriod,resourceDayDrilldown,resourcePeriodModes,type ResourcePeriodScale} from './resourceAnalysisPeriod.ts';
import {resourceTimeProjectClosed,resourceTimeWeekContext,type ResourceTimeProject} from './resourceTimeProjects.ts';
const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function staffingRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function staffingRecordUnavailable(reference:string,readSucceeded:boolean,visibleRecord:unknown){
 return Boolean(reference&&readSucceeded&&!visibleRecord);
}

type StaffingNeedReference={id:string;project_id:string};
type StaffingAssignmentReference=StaffingNeedReference&{employee_id:string;start_date:string;end_date:string;staffing_need_id?:string|null};
type TimeAssignmentReference={id?:string|null;project_id:string;employee_id:string;start_date?:string|null;end_date?:string|null;staffing_need_id?:string|null;assignment_status?:string|null};
export const staffingTimeEligibleStatuses=['planned','confirmed','active'] as const;

type StaffingAssignmentSearch=Pick<URLSearchParams,'getAll'>;
const staffingTimeOriginKey='timeAssignmentOrigin';
export const projectStaffingTimeOriginKey='timeProjectAssignmentOrigin';
export const projectStaffingAssignmentSelection={projectStaffingAssignment:''};

function projectStaffingTimeScope(search:StaffingAssignmentSearch){
 const scope=new URLSearchParams();
 for(const key of ['q','scopeStatus','scopeFrom','scopeTo']){
  const values=search.getAll(key);
  const value=values[0];
  if(values.length===1&&value&&value.length<=120&&!/[\u0000-\u001f\u007f]/.test(value))scope.set(key,value);
 }
 return scope;
}

export function projectStaffingSelectedAssignment<T extends {id:string}>(readableRows:readonly T[],search:StaffingAssignmentSearch){
 const values=search.getAll('projectStaffingAssignment');
 const id=values.length===1?staffingRecordId(values[0]):null;
 if(!id)return null;
 const matches=readableRows.filter(row=>staffingRecordId(row.id)===id);
 return matches.length===1?matches[0]:null;
}
const staffingCapacityOriginKey='capacityAssignmentOrigin';
const staffingOriginMaxLength=1600;
const staffingOriginScopeFields={
 projectId:36,charge_resource:36,charge_client:120,charge_status:40,charge_site:120,charge_department:120,
 charge_search:120,charge_period:12,charge_from:10,charge_to:10,charge_offset:3,charge_scale:8,charge_horizon:3,
 staffingNeedScope:36,
} as const;

function readStaffingAssignmentOrigin(query:StaffingAssignmentSearch,assignment:TimeAssignmentReference){
 const scope=new URLSearchParams();
 for(const [key,maxLength] of Object.entries(staffingOriginScopeFields)){
  const values=query.getAll(key);
  const value=values[0];
  if(values.length!==1||!value||value.length>maxLength||/[\u0000-\u001f\u007f]/.test(value))continue;
  if(key==='projectId'&&value!=='all'&&staffingRecordId(value)!==assignment.project_id)continue;
  if(key==='charge_resource'&&value!=='all'&&staffingRecordId(value)!==assignment.employee_id)continue;
  if(key==='staffingNeedScope'&&(!staffingRecordId(value)||staffingRecordId(value)!==staffingRecordId(assignment.staffing_need_id)))continue;
  if(key==='charge_period'&&!resourcePeriodModes.some(mode=>mode===value))continue;
  if(key==='charge_scale'&&!['day','week','month','quarter','year'].includes(value))continue;
  if(key==='charge_offset'&&(!/^-?\d+$/.test(value)||Math.abs(Number(value))>52))continue;
  if(key==='charge_horizon'&&(!/^\d+$/.test(value)||Number(value)<1||Number(value)>104))continue;
  scope.set(key,value);
 }
 const period=scope.get('charge_period'),from=scope.get('charge_from'),to=scope.get('charge_to');
 const offset=Number(scope.get('charge_offset')??'0');
 const scale=(scope.get('charge_scale')??'week') as ResourcePeriodScale;
 const window=period==='custom'&&from&&to&&assignment.start_date?resourceAnalysisPeriod({mode:'custom',today:assignment.start_date,offset,scale,from,to}):null;
 if(period==='custom'&&(!window||window.error||!assignment.start_date||!assignment.end_date||window.from>assignment.end_date||window.to<assignment.start_date)){
  for(const key of ['charge_period','charge_from','charge_to','charge_offset'])scope.delete(key);
 }
 return scope;
}

export function staffingAssignmentTimeHref(orgId:string,assignment:StaffingAssignmentReference,origin?:StaffingAssignmentSearch){
 const id=staffingRecordId(assignment.id),project=staffingRecordId(assignment.project_id),resource=staffingRecordId(assignment.employee_id);
 if(!id||!project||!resource||resourceAnalysisPeriod({mode:'custom',today:assignment.start_date,offset:0,scale:'week',from:assignment.start_date,to:assignment.end_date}).error)return null;
 const query=new URLSearchParams({tab:'entries',resource,project:`project:${project}`,timeAssignmentId:id,timeAssignmentFrom:assignment.start_date,timeAssignmentTo:assignment.end_date});
 if(origin)query.set(staffingTimeOriginKey,readStaffingAssignmentOrigin(origin,assignment).toString());
 return `/${encodeURIComponent(orgId)}/rh/temps-activites?${query}`;
}

export function projectStaffingTimeHref(orgId:string,assignment:StaffingAssignmentReference,origin:StaffingAssignmentSearch){
 const href=staffingAssignmentTimeHref(orgId,assignment);
 const projectId=staffingRecordId(assignment.project_id);
 if(!orgId||!projectId||!href)return null;
 const scope=projectStaffingTimeScope(origin);
 scope.set('project',projectId);
 const query=new URLSearchParams(href.split('?')[1]);
 query.set(projectStaffingTimeOriginKey,scope.toString());
 return `/${encodeURIComponent(orgId)}/rh/temps-activites?${query}`;
}

export function staffingTimeContext(orgId:string,filters:{resource:string;project:string;timeAssignmentId:string;timeAssignmentFrom:string;timeAssignmentTo:string},assignments:readonly TimeAssignmentReference[],search?:StaffingAssignmentSearch){
 if(search&&['resource','project','timeAssignmentId','timeAssignmentFrom','timeAssignmentTo'].some(key=>search.getAll(key).length!==1))return null;
 const id=staffingRecordId(filters.timeAssignmentId);
 const employeeId=staffingRecordId(filters.resource);
 const projectId=filters.project.startsWith('project:')?staffingRecordId(filters.project.slice(8)):null;
 if(!orgId||!id||!employeeId||!projectId)return null;
 const matches=assignments.filter(row=>row.id===id&&row.employee_id===employeeId&&row.project_id===projectId&&row.start_date===filters.timeAssignmentFrom&&row.end_date===filters.timeAssignmentTo);
 const assignment=matches.length===1?matches[0]:null;
 if(!assignment?.start_date||!assignment.end_date||!staffingTimeEligibleStatuses.some(status=>status===assignment.assignment_status))return null;
 const {start_date:from,end_date:to}=assignment;
 if(resourceAnalysisPeriod({mode:'custom',today:from,offset:0,scale:'week',from,to}).error)return null;
 const origins=search?.getAll(staffingTimeOriginKey)??[];
 const projectOrigins=search?.getAll(projectStaffingTimeOriginKey)??[];
 if(projectOrigins.length){
  if(projectOrigins.length!==1||projectOrigins[0].length>staffingOriginMaxLength||origins.length)return null;
  const source=new URLSearchParams(projectOrigins[0]);
  const sourceProjects=source.getAll('project');
  if(sourceProjects.length!==1||staffingRecordId(sourceProjects[0])!==projectId)return null;
  const scope=projectStaffingTimeScope(source);
  scope.set('view','team');
  scope.set('projectStaffingAssignment',id);
  return {from,to,returnHref:`/${encodeURIComponent(orgId)}/projects/${projectId}?${scope}`,returnModule:'projects' as const};
 }
 const params=origins.length===1&&origins[0].length<=staffingOriginMaxLength?readStaffingAssignmentOrigin(new URLSearchParams(origins[0]),assignment):new URLSearchParams({projectId,charge_resource:employeeId,charge_period:'custom',charge_from:from,charge_to:to});
 if(params.has('staffingNeedScope'))params.set('projectId',projectId);
 params.set('charge_view','assignments');
 params.set('staffingAssignmentId',id);
 return {from,to,returnHref:`/${encodeURIComponent(orgId)}/rh/charge?${params}`,returnModule:'resources' as const};
}
export type StaffingOwnTimeScope=Readonly<{
 assignmentId:string;
 employeeId:string;
 projectId:string;
 from:string;
 to:string;
}>;

/** Resolve prefill only after the caller has verified the active tenant and source. */
export function staffingOwnTimeScope(
 context:Pick<NonNullable<ReturnType<typeof staffingTimeContext>>,'from'|'to'>|null,
 filters:{timeAssignmentId:string;resource:string;project:string},
 selfEmployeeId:string|null,
 projects:readonly ResourceTimeProject[],
):StaffingOwnTimeScope|null{
 const assignmentId=staffingRecordId(filters.timeAssignmentId);
 const employeeId=staffingRecordId(filters.resource);
 const projectId=filters.project.startsWith('project:')?staffingRecordId(filters.project.slice(8)):null;
 if(!context||!assignmentId||!employeeId||employeeId!==selfEmployeeId||!projectId)return null;
 const matches=projects.filter(project=>project.id===projectId);
 if(matches.length!==1||resourceTimeProjectClosed(matches[0]))return null;
 return {assignmentId,employeeId,projectId,from:context.from,to:context.to};
}

export function staffingOwnTimeScopeMatches(open:StaffingOwnTimeScope,current:StaffingOwnTimeScope|null){
 return !!current&&open.assignmentId===current.assignmentId&&open.employeeId===current.employeeId&&
  open.projectId===current.projectId&&open.from===current.from&&open.to===current.to;
}

export function staffingOwnTimeWeekAllowed(scope:StaffingOwnTimeScope,monday:string){
 return !!monday&&resourceTimeWeekContext(monday,'')===monday&&
  monday>=resourceTimeWeekContext(scope.from,'')&&monday<=resourceTimeWeekContext(scope.to,'');
}

export function staffingOwnTimeInitialWeek(scope:StaffingOwnTimeScope,today:string){
 const current=resourceTimeWeekContext(today,'');
 if(staffingOwnTimeWeekAllowed(scope,current))return current;
 return resourceTimeWeekContext(current>scope.to?scope.to:scope.from,'');
}

export function staffingOwnTimeIncludesDay(scope:StaffingOwnTimeScope,date:string){
 return date>=scope.from&&date<=scope.to;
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

export function staffingDailyAssignmentsHref(orgId:string,projectId:string,employeeId:string,date:string){
 const project=staffingRecordId(projectId),resource=staffingRecordId(employeeId);
 if(!orgId||!project||!resource||!resourceDayDrilldown(date,date))return null;
 const query=new URLSearchParams({
  charge_view:'assignments',projectId:project,charge_resource:resource,charge_period:'custom',
  charge_from:date,charge_to:date,charge_offset:'0',charge_scale:'day',
 });
 return `/${encodeURIComponent(orgId)}/rh/charge?${query}`;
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
 for(const key of ['staffingNeedId','staffingNeedScope','staffingAssignmentId','capacityNeedId',staffingCapacityOriginKey,'charge_client','charge_status','charge_site','charge_department','charge_search','charge_capacity_source'])next.delete(key);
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
 const view=search.getAll('charge_view');
 if(view.length===1&&view[0]==='assignments'){
  const origin=readStaffingAssignmentOrigin(search,assignment).toString();
  if(origin.length<=staffingOriginMaxLength)next.set(staffingCapacityOriginKey,origin);
 }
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
 const origin=search.getAll(staffingCapacityOriginKey);
 if(origin.length===1&&origin[0].length<=staffingOriginMaxLength){
  const scope=readStaffingAssignmentOrigin(new URLSearchParams(origin[0]),assignment);
  // The capacity context owns validation of the relationship to this need.
  for(const key of Object.keys(staffingOriginScopeFields))next.delete(key);
  for(const [key,value] of scope)next.set(key,value);
 }
 next.set('charge_view','assignments');
 next.set('staffingAssignmentId',assignmentId);
 next.delete('capacityAssignmentId');
 next.delete('capacityNeedId');
 next.delete(staffingCapacityOriginKey);
 next.delete('staffingNeedScope');
 if(needId){
  next.set('projectId',projectId);
  next.set('staffingNeedScope',needId);
 }
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function staffingNeedCapacityReturnHref(orgId:string,needs:readonly StaffingNeedReference[],search:URLSearchParams){
 if(!orgId||search.getAll('charge_view').length!==1||search.get('charge_view')!=='employees'||search.has('capacityAssignmentId')||search.getAll('capacityNeedId').length!==1||search.getAll('projectId').length!==1)return null;
 const need=visibleStaffingNeed(needs,staffingRecordId(search.get('capacityNeedId')),staffingRecordId(search.get('projectId')));
 return need?staffingNeedHref(orgId,need,'assignments',search):null;
}
