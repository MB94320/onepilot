import type {QueryClient} from '@tanstack/react-query';
import {staffingRecordId} from './staffingRecordNavigation.ts';
import {resourceAnalysisPeriod} from './resourceAnalysisPeriod.ts';

export type StaffingDemandProjection={requested_hours:number|null;assigned_hours:number|null;remaining_to_staff_hours:number|null};
/** A missing demand is not a zero-hour project. Aggregates cannot conceal it. */
// Staffing hours are stored to hundredths. Allocations are stored as ratios
// to four decimal places, so the percentage also has two decimal places.
export const staffingQuantityStep = '0.01';

export function staffingAllocationPercent(ratio:number) {
 return Number((ratio*100).toFixed(2));
}

const staffingApprovalStatuses = new Set(['confirmed','active']);
const staffingAllocationStatuses = new Set(['proposed','planned','confirmed','active']);

/** Only the per-assignment threshold is locally decidable. The server also checks concurrent assignments. */
export function staffingAssignmentValidationRequired(status:string,allocationPercent:number){
 return staffingApprovalStatuses.has(status) ||
  staffingAllocationStatuses.has(status)&&Number.isFinite(allocationPercent)&&allocationPercent>100;
}

export function staffingAssignmentAuthorityIssue(status:string,allocationPercent:number,capabilities:{canWrite?:boolean;canValidate?:boolean}){
 if(capabilities.canWrite!==true)return 'writeRequired';
 if(!staffingAssignmentValidationRequired(status,allocationPercent)||capabilities.canValidate===true)return undefined;
 return capabilities.canValidate===false?'validationRequired':'validationUnavailable';
}

/** A requested function may prefill an assignment only while it is still in the active tenant register. */
export function staffingAssignmentFunctionId(value:unknown,roles:readonly {id:string}[]){
 const id=staffingRecordId(value);
 return id&&roles.filter(role=>staffingRecordId(role.id)===id).length===1?id:null;
}

type StaffingAssignmentNeedPeriod={start_date:string;end_date:string;staffing_status:string};

function staffingCalendarDay(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const day=Date.parse(value);
 return Number.isFinite(day)&&new Date(day).toISOString().slice(0,10)===value?day:null;
}

/** Mirrors the date and linked-need checks of the canonical assignment contract. */
export function staffingAssignmentPeriodIssue(start:string,end:string,status:string,need?:StaffingAssignmentNeedPeriod){
 const from=staffingCalendarDay(start),to=staffingCalendarDay(end);
 if(from===null||to===null||to<from||to-from>3660*86_400_000)return 'dates';
 if(!need)return undefined;
 const needFrom=staffingCalendarDay(need.start_date),needTo=staffingCalendarDay(need.end_date);
 if(needFrom===null||needTo===null||from<needFrom||to>needTo)return 'needPeriodMismatch';
 if(staffingAllocationStatuses.has(status)&&!['open','partially_staffed','staffed'].includes(need.staffing_status))return 'needNotOngoing';
 return undefined;
}

export type StaffingAssignmentReceipt={
 id:string;employee_id:string;project_id:string;staffing_need_id:string|null;start_date:string;end_date:string;
};

export type StaffingAssignmentWrite=Omit<StaffingAssignmentReceipt,'id'>&{
 organization_id:string;function_id:string;planned_hours:number;allocation_percent:number;assignment_status:string;assignment_reason:string;
};
export type StaffingAssignmentAttempt=Readonly<{id:string;values:StaffingAssignmentWrite}>;
export type StaffingAssignmentEditAttempt=StaffingAssignmentAttempt&{expectedUpdatedAt:string};
type StaffingAssignmentValues=Omit<StaffingAssignmentWrite,'function_id'|'assignment_reason'>&{function_id:string|null;assignment_reason:string|null};
export type StaffingAssignmentStored=StaffingAssignmentValues&{id:string;updated_at:string};

export function staffingAssignmentWriteMatches(expected:StaffingAssignmentValues,actual:StaffingAssignmentValues){
 return expected.organization_id===actual.organization_id&&expected.employee_id===actual.employee_id&&
  expected.project_id===actual.project_id&&expected.staffing_need_id===actual.staffing_need_id&&
  expected.function_id===actual.function_id&&expected.start_date===actual.start_date&&expected.end_date===actual.end_date&&
  expected.planned_hours===actual.planned_hours&&expected.allocation_percent===actual.allocation_percent&&
  expected.assignment_status===actual.assignment_status&&expected.assignment_reason===actual.assignment_reason;
}

function assignmentVersion(value:unknown){
 if(typeof value!=='string')return null;
 const instant=Date.parse(value);
 if(!Number.isFinite(instant))return null;
 const fraction=value.match(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/)?.[1]??'';
 return BigInt(instant)*BigInt(1000)+BigInt(fraction.padEnd(6,'0').slice(3,6));
}

export function staffingAssignmentEditMatches(attempt:StaffingAssignmentEditAttempt,row:StaffingAssignmentStored|null){
 if(!row||row.id!==attempt.id||!staffingAssignmentWriteMatches(attempt.values,row))return false;
 const before=assignmentVersion(attempt.expectedUpdatedAt),after=assignmentVersion(row.updated_at);
 return before!==null&&after!==null&&after>before;
}

export function staffingAssignmentInRegister(receipt:StaffingAssignmentStored,rows:readonly StaffingAssignmentStored[]){
 const matches=rows.filter(row=>row.id===receipt.id);
 const expected=assignmentVersion(receipt.updated_at);
 return matches.length===1&&expected!==null&&assignmentVersion(matches[0].updated_at)===expected&&staffingAssignmentWriteMatches(receipt,matches[0])
  ?matches[0]:null;
}

/** A confirmed write supplies identity and dates; the destination still requires canonical READ. */
export function staffingAssignmentReceiptHref(orgId:string,receipt:StaffingAssignmentReceipt,search:URLSearchParams){
 const id=staffingRecordId(receipt.id);
 const employee=staffingRecordId(receipt.employee_id);
 const project=staffingRecordId(receipt.project_id);
 const need=staffingRecordId(receipt.staffing_need_id);
 if(!orgId||!id||!employee||!project||(receipt.staffing_need_id!==null&&!need)||
  staffingAssignmentPeriodIssue(receipt.start_date,receipt.end_date,'planned'))return null;
 const next=new URLSearchParams();
 for(const key of ['charge_scale','charge_horizon']){
  const values=search.getAll(key);
  if(values.length===1&&values[0])next.set(key,values[0]);
 }
 next.set('charge_view','assignments');
 next.set('projectId',project);
 next.set('charge_resource',employee);
 const preferred=next.get('charge_scale');
 const scale=(['day','week','month','quarter','year'] as const).find(value=>value===preferred)??'week';
 const window={mode:'custom' as const,today:receipt.start_date,from:receipt.start_date,to:receipt.end_date,offset:0};
 const effectiveScale=resourceAnalysisPeriod({...window,scale}).error?'week':scale;
 if(!resourceAnalysisPeriod({...window,scale:effectiveScale}).error){
  next.set('charge_period','custom');
  next.set('charge_from',receipt.start_date);
  next.set('charge_to',receipt.end_date);
  next.set('charge_offset','0');
  if(effectiveScale!==scale)next.set('charge_scale',effectiveScale);
 }
 next.set('staffingAssignmentId',id);
 if(need)next.set('staffingNeedScope',need);
 else next.delete('staffingNeedScope');
 return `/${encodeURIComponent(orgId)}/rh/charge?${next}`;
}

export function resourceStaffingTotals(projects:readonly StaffingDemandProjection[]){
 const knownSum=(field:keyof StaffingDemandProjection)=>!projects.length||projects.some(row=>row[field]===null||!Number.isFinite(row[field]))?null:projects.reduce((sum,row)=>sum+row[field]!,0);
 const requested=knownSum('requested_hours'),assigned=knownSum('assigned_hours'),remaining=knownSum('remaining_to_staff_hours');
 return {requested,assigned,remaining,coverage:requested!==null&&requested>0&&assigned!==null?assigned/requested:null};
}

/** Projects with a measurable demand, aligned with the same assignment scope. */
export function resourceStaffingDemandCoverage(projects:readonly (StaffingDemandProjection & {staffing_need_count:number})[]){
 const eligible=projects.filter(row=>row.staffing_need_count>0&&row.requested_hours!==null&&Number.isFinite(row.requested_hours));
 const comparable=eligible.filter(row=>row.requested_hours!>0&&row.assigned_hours!==null&&Number.isFinite(row.assigned_hours));
 const remaining=eligible.filter(row=>row.remaining_to_staff_hours!==null&&Number.isFinite(row.remaining_to_staff_hours));
 const totals=resourceStaffingTotals(comparable);
 return {coverage:totals.coverage,coveredProjects:comparable.length,remaining:resourceStaffingTotals(remaining).remaining,remainingProjects:remaining.length,totalProjects:projects.length};
}

type StaffingWorkloadPoint={capacity:number|null;assigned:number|null;overload:number|null;comparablePopulation:number;totalPopulation:number};

/** Adds only comparable resource-period observations, always in hours. */
export function resourceStaffingWorkloadCoverage(points:readonly StaffingWorkloadPoint[],absencesMissing:boolean){
 const usable=absencesMissing?[]:points.filter(point=>point.comparablePopulation>0&&point.capacity!==null&&point.assigned!==null&&point.overload!==null);
 const sum=(key:"capacity"|"assigned"|"overload")=>usable.length?usable.reduce((total,point)=>total+point[key]!,0):null;
 const capacity=sum("capacity"),assigned=sum("assigned");
 return {capacity,assigned,overload:sum("overload"),occupation:capacity!==null&&capacity>0&&assigned!==null?assigned/capacity:null,
  comparable:usable.reduce((count,point)=>count+point.comparablePopulation,0),total:points.reduce((count,point)=>count+point.totalPopulation,0)};
}


/** Refresh the other read models after a confirmed write. The author keeps
 * the exact register receipt and refresh it already owns. */
export function refreshStaffingReadModels(
 cache:Pick<QueryClient,'invalidateQueries'>,
 organizationReferences:readonly (string|null|undefined)[],
 projectId:string,
 source:'resources'|'project',
){
 const references=new Set(organizationReferences.filter(reference=>typeof reference==='string'&&reference.length>0));
 return cache.invalidateQueries({predicate:({queryKey})=>{
  const [kind,tenant,project]=queryKey;
  if(typeof tenant!=='string'||!references.has(tenant))return false;
  if(kind==='resource-decision-capacity'||(source==='project'&&kind==='staffing-capacity'))return true;
  return project===projectId&&(kind==='project-resource-projection'||kind==='project-staffing-capacity-totals'||
   (source==='resources'&&kind==='project-staffing'));
 }});
}
