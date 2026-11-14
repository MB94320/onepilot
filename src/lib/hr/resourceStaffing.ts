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
