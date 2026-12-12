import {resourcePeriodDates,resourceWorkload,resourceAssignedLoad,type ResourceContract,type ResourcePerson,type ResourceSources,type ResourceAssignment,type ResourceTimeEntry,type AbsenceOverview} from './resourceWorkloadEngine.ts';

type Assignment=ResourceAssignment;
type Entry=ResourceTimeEntry;
export function projectResourceProjection({projectId,startDate,endDate,people,contracts,absences,assignments,timeEntries,schedules=[],calendars=[],holidays=[]}:{projectId:string;startDate:string;endDate:string;people:(ResourcePerson&{name:string})[];contracts:readonly ResourceContract[];absences:readonly AbsenceOverview[];assignments:readonly Assignment[];timeEntries:readonly Entry[];schedules?:ResourceSources['schedules'];calendars?:ResourceSources['calendars'];holidays?:ResourceSources['holidays'];defaultWeeklyHours?:number}){
 const days=resourcePeriodDates(startDate,endDate);
 const weeks:{from:string;to:string}[]=[];
 for(let index=0;index<days.length;){
  const from=days[index];
  const weekday=new Date(from+'T00:00:00Z').getUTCDay();
  const lastIndex=Math.min(index+(7-weekday)%7,days.length-1);
  weeks.push({from,to:days[lastIndex]});
  index=lastIndex+1;
 }
 const active=assignments.filter(row=>['planned','confirmed','active'].includes(row.assignment_status));
 const projectAssignments=active.filter(row=>row.project_id===projectId);
 const ids=new Set(projectAssignments.map(row=>row.employee_id));
 const selectedPeople=people.filter(person=>ids.has(person.id));
 if(selectedPeople.length!==ids.size)throw Error('RESOURCE_PROJECTION_INCOMPLETE');
 const sources={contracts,absences,schedules,calendars,holidays};
 const rows=selectedPeople.map(person=>{
  const resourceAssignments=active.filter(row=>row.employee_id===person.id);
  const measured=resourceWorkload(person,startDate,endDate,sources,resourceAssignments,timeEntries.filter(row=>row.project_id===projectId));
  const planned=resourceAssignedLoad(person,startDate,endDate,projectAssignments,sources);
  if(measured.capacity===null||measured.absence===null||measured.assigned===null||planned===null)throw Error('RESOURCE_CAPACITY_UNAVAILABLE');
  const capacity=measured.capacity,absence=measured.absence,allProjectsPlanned=measured.assigned;
  // Public projection carries actualEntries; zero is an accumulator only and
  // never displayed as a measured actual when no approved entry exists.
  if(measured.actualEntries>0&&measured.actual===null)throw Error('RESOURCE_ACTUAL_UNAVAILABLE');
  const actual=measured.actual??0;
  let overload=0;
  for(const week of weeks){
   const slice=resourceWorkload(person,week.from,week.to,sources,resourceAssignments,[]);
   if(slice.overload===null)throw Error('RESOURCE_CAPACITY_UNAVAILABLE');
   overload+=slice.overload;
  }
  return {id:person.id,name:person.name,planned,actual,actualEntries:measured.actualEntries,capacity,absence,allProjectsPlanned,available:Math.max(capacity-allProjectsPlanned,0),overload,utilization:capacity>0?allProjectsPlanned/capacity*100:null};
 });
 return {startDate,endDate,rows,planned:rows.reduce((total,row)=>total+row.planned,0),capacity:rows.reduce((total,row)=>total+row.capacity,0),available:rows.reduce((total,row)=>total+row.available,0),actual:rows.reduce((total,row)=>total+row.actual,0),actualEntries:rows.reduce((total,row)=>total+row.actualEntries,0),overload:rows.reduce((total,row)=>total+row.overload,0),overloadedResources:rows.filter(row=>row.overload>1e-8).length};
}
export type ProjectResourceProjection=ReturnType<typeof projectResourceProjection>;

/** The chart may have known measures even when the capacity register is unavailable. */
export function hasProjectResourceCapacity(value:Partial<ProjectResourceProjection>|null|undefined):value is ProjectResourceProjection {
 return Boolean(value && Array.isArray(value.rows) && value.startDate && value.endDate
  && [value.planned,value.capacity,value.available,value.actual,value.actualEntries,value.overload,value.overloadedResources].every(Number.isFinite));
}

/** Calendar-month slices use the very same Resource engine, not assignment totals as capacity. */
export function projectResourceMonthlyProjection(input: Parameters<typeof projectResourceProjection>[0]) {
 const days=resourcePeriodDates(input.startDate,input.endDate);
 // Retain the full-period validity check before projecting individual months.
 projectResourceProjection(input);
 const months=new Map<string,{startDate:string;endDate:string}>();
 for(const date of days){
  const month=date.slice(0,7);
  const slice=months.get(month);
  if(slice)slice.endDate=date;
  else months.set(month,{startDate:date,endDate:date});
 }
 return [...months].map(([month,range])=>({...projectResourceProjection({...input,...range}),month}));
}
