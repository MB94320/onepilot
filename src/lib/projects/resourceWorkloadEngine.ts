/** Canonical Resource engine shared by Resource and contextual Project projections.
 * Both the Resource workspace and Project projection consume these functions.
 * No staffing assignment is proof of actual hours or skill validation.
 */
export type EmployeeOverview = Readonly<{employee_id:string}>;
export type EmployeeContract = Readonly<{employee_id:string;status?:string|null;is_primary?:boolean|null;start_date?:string|null;end_date?:string|null;weekly_hours?:number|null;weekly_working_hours?:number|null;weekly_contract_hours?:number|null;base_weekly_hours?:number|null;daily_working_hours?:number|null;activity_rate?:number|null;activity_rate_percent?:number|null}>;
export type AbsenceOverview = Readonly<{employee_id:string;status:string|null;absence_type_code:string|null;absence_type_name:string|null;absence_category:string|null;reduces_capacity:boolean|null;is_archived?:boolean|null;hr_review_is_blocking?:boolean|null;start_date:string|null;end_date:string|null;start_period:string|null;end_period:string|null}>;
export type StaffingAssignment = Readonly<{start_date:string;end_date:string;planned_hours:number}>;
export type TimeEntry = Readonly<{entry_date:string;hours:number}>;

export type ResourcePerson = Readonly<{id:string;calendar_id?:string|null;site_id?:string|null;site?:{country_code:string|null}|{country_code:string|null}[]|null;country_code?:string|null;arrival_date?:string|null;departure_date?:string|null}>;
export type ResourceContract = EmployeeContract & Readonly<{id?:string;work_schedule_id?:string|null;working_time_type?:string|null;weekly_pattern?:unknown;weekly_work_pattern?:unknown;loaded_hourly_cost?:number|null;loaded_daily_cost?:number|null;cost_currency?:string|null}>;
export type WorkSchedule = Readonly<{id:string;monday_hours:number|null;tuesday_hours:number|null;wednesday_hours:number|null;thursday_hours:number|null;friday_hours:number|null;saturday_hours:number|null;sunday_hours:number|null}>;
export type HolidayCalendar = Readonly<{id:string;site_id:string|null;country_code:string|null;is_default:boolean;is_active:boolean;created_at?:string}>;
export type CalendarException = Readonly<{calendar_id:string;holiday_date:string;is_working_day:boolean;hours_override:number|null}>;
export type ResourceSources = Readonly<{contracts:readonly ResourceContract[];schedules:readonly WorkSchedule[];calendars:readonly HolidayCalendar[];holidays:readonly CalendarException[];absences:readonly AbsenceOverview[];absencesAvailable?:boolean}>;
export type ResourceAssignment = Readonly<{employee_id:string;project_id:string;assignment_status:string;start_date:string;end_date:string;planned_hours:number|null}>;
export type ResourceTimeEntry = Readonly<{employee_id:string;project_id:string;entry_date:string;hours:number;status:string}>;
const dayNames=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'] as const;
const approvedAbsences=new Set(['approved','validated','manager_approved','hr_approved']);
const finiteHours=(value:unknown):number|null => {
  if(value===null||value===undefined||value==='')return null;
  const n=typeof value==='number'?value:typeof value==='string'?Number(value):NaN;
  return Number.isFinite(n)&&n>=0&&n<=24?n:null;
};
const object=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
function isoDate(value:string):Date {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('RESOURCE_HORIZON_UNAVAILABLE');
  const date=new Date(value+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw Error('RESOURCE_HORIZON_UNAVAILABLE');
  return date;
}
export function resourcePeriodDates(start:string,end:string):string[] {
  const a=isoDate(start),b=isoDate(end),span=(b.getTime()-a.getTime())/86400000;
  if(span<0||span>3660)throw Error('RESOURCE_HORIZON_UNAVAILABLE');
  return Array.from({length:span+1},(_,i)=>new Date(a.getTime()+i*86400000).toISOString().slice(0,10));
}
const dates=resourcePeriodDates;
/** Same priority as get_hr_employee_holiday_calendar: site, site/employee country,
 * org default; default first then oldest creation. An unresolved tie stays unknown. */
export function resourceCalendar(person:ResourcePerson,calendars:readonly HolidayCalendar[]):HolidayCalendar|null {
  const active=calendars.filter(c=>c.is_active);
  if(person.calendar_id!==undefined) return active.find(c=>c.id===person.calendar_id)??null;
  const site=Array.isArray(person.site)?person.site.length===1?person.site[0]:null:person.site;
  const country=site?.country_code??person.country_code;
  for(const group of [active.filter(c=>!!person.site_id&&c.site_id===person.site_id),active.filter(c=>!c.site_id&&!!country&&c.country_code?.toUpperCase()===country.toUpperCase()),active.filter(c=>c.is_default)]){
    if(!group.length)continue;
    if(group.length===1)return group[0];
    const preferred=group.some(c=>c.is_default)?group.filter(c=>c.is_default):group;
    if(preferred.length===1)return preferred[0];
    if(preferred.some(c=>!c.created_at))return null;
    const ordered=preferred.slice().sort((a,b)=>a.created_at!.localeCompare(b.created_at!));
    return ordered[0].created_at===ordered[1].created_at?null:ordered[0];
  }
  return null;
}
export function resourceContractAt(person:ResourcePerson,date:string,contracts:readonly ResourceContract[]) {
  const candidates=contracts.filter(c=>c.employee_id===person.id&&!!c.start_date&&c.start_date<=date&&(!c.end_date||c.end_date>=date)&&['active','signed','current','confirmed'].includes(c.status??''));
  const primary=candidates.filter(c=>c.is_primary);
  const selected=primary.length?primary:candidates;
  return selected.length===1?selected[0]:null;
}
function workDay(contract:ResourceContract,date:string,schedules:readonly WorkSchedule[]) {
  const name=dayNames[isoDate(date).getUTCDay()];
  for(const raw of [contract.weekly_work_pattern,contract.weekly_pattern]){
    const days=object(object(raw)?.days);
    if(!days)continue;
    // An incomplete pattern is not permission to invent the other days.
    if(!dayNames.every(day=>Object.hasOwn(days,day)))return null;
    const day=object(days[name]);
    const morning=finiteHours(day?.morningHours),afternoon=finiteHours(day?.afternoonHours);
    if(morning===null||afternoon===null||morning+afternoon>24)return null;
    return {hours:morning+afternoon,morning,afternoon};
  }
  const schedule=schedules.find(s=>s.id===contract.work_schedule_id);
  const hours=finiteHours(schedule?.[`${name}_hours`]);
  return hours===null?null:{hours,morning:null,afternoon:null};
}
/** Capacity is measured on the applicable contract's actual daily pattern.
 * A weekly total alone cannot prove a daily calendar; no 35h/5-day fallback. */
function measureResourceCapacity(person:ResourcePerson,start:string,end:string,sources:ResourceSources,reference=false) {
  const calendar=resourceCalendar(person,sources.calendars);
  if(!calendar)return {gross:null,absence:null,capacity:null,reason:'Calendrier non renseigné'};
  let gross=0,absence=0;
  const personContracts=sources.contracts.filter(c=>c.employee_id===person.id);
  const calendarExceptions=new Map<string,CalendarException[]>();
  for(const row of sources.holidays.filter(h=>h.calendar_id===calendar.id))calendarExceptions.set(row.holiday_date,[...(calendarExceptions.get(row.holiday_date)??[]),row]);
  // Archival is presentation/history, not cancellation of an approved absence.
  const missingAbsences = !reference && sources.absencesAvailable === false;
  const candidates=reference||missingAbsences?[]:sources.absences.filter(a=>a.employee_id===person.id&&approvedAbsences.has(a.status??'')&&!!a.start_date&&!!a.end_date&&a.start_date<=end&&a.end_date>=start);
  if(candidates.some(a=>a.status==='manager_approved'&&a.hr_review_is_blocking==null))return {gross:null,absence:null,capacity:null,reason:'Règle de validation de l’absence non renseignée'};
  const approved=candidates.filter(a=>a.status!=='manager_approved'||a.hr_review_is_blocking===false);
  if(approved.some(a=>a.reduces_capacity===null))return {gross:null,absence:null,capacity:null,reason:'Impact capacité de l’absence non renseigné'};
  const relevant=approved.filter(a=>a.reduces_capacity===true);
  for(const date of dates(start,end)){
    // Availability dates reduce actual capacity, not a known full-time reference.
    // The denominator still requires an applicable dated contract on EVERY date;
    // a new contract is never projected backwards to fill missing history.
    if(!reference&&((person.arrival_date&&date<person.arrival_date)||(person.departure_date&&date>person.departure_date)))continue;
    const contract=resourceContractAt(person,date,personContracts);
    if(!contract)return {gross:null,absence:null,capacity:null,reason:'Contrat applicable absent ou ambigu'};
    const pattern=reference?referenceDay(contract,date,sources.schedules):workDay(contract,date,sources.schedules);
    if(!pattern)return {gross:null,absence:null,capacity:null,reason:'Rythme de travail non renseigné'};
    const exceptions=calendarExceptions.get(date)??[];
    if(exceptions.length>1)return {gross:null,absence:null,capacity:null,reason:'Exception calendrier ambiguë'};
    const exception=exceptions[0];
    const hours=exception?(exception.is_working_day?(exception.hours_override===null?pattern.hours:finiteHours(exception.hours_override)):0):pattern.hours;
    if(hours===null)return {gross:null,absence:null,capacity:null,reason:'Exception calendrier invalide'};
    gross+=hours;
    let morning=false,afternoon=false;
    for(const row of relevant){
      if(!row.start_date||!row.end_date||date<row.start_date||date>row.end_date)continue;
      const first=date===row.start_date?getPeriodToken(row.start_period):'full';
      const last=date===row.end_date?getPeriodToken(row.end_period):'full';
      morning ||= first!=='afternoon';
      afternoon ||= last!=='morning';
    }
    if(morning&&afternoon)absence+=hours;
    else if((morning||afternoon)&&hours>0){
      if(pattern.morning===null||pattern.afternoon===null||hours!==pattern.hours)return {gross:null,absence:null,capacity:null,reason:'Répartition demi-journée non renseignée'};
      absence+=morning?pattern.morning:pattern.afternoon;
    }
  }
  if (missingAbsences) return {gross, absence:null, capacity:null, reason:'Absences applicables indisponibles'};
  return {gross,absence,capacity:gross-absence,reason:null};
}
/** Existing capacity interface stays contractual/net. Reference measurements
 * below reuse this same dated contract/calendar loop, never a second engine. */
export function resourceCapacity(person:ResourcePerson,start:string,end:string,sources:ResourceSources){return measureResourceCapacity(person,start,end,sources);}
function referenceDay(contract:ResourceContract,date:string,schedules:readonly WorkSchedule[]){
 const modern=object(contract.weekly_work_pattern),legacy=object(contract.weekly_pattern);
 const raw=modern?.days?modern:legacy;
 if(raw&&Object.hasOwn(raw,'fullTimeReference')&&raw.fullTimeReference!==null){
  const reference=object(raw.fullTimeReference),daily=object(reference?.dailyHours);
  if(!reference||reference.sourceScheduleId!==contract.work_schedule_id||!daily||!dayNames.every(day=>finiteHours(daily[day])!==null)||!dayNames.some(day=>(finiteHours(daily[day])??0)>0))return null;
  return {hours:finiteHours(daily[dayNames[isoDate(date).getUTCDay()]])!,morning:null,afternoon:null};
 }
 // A declared full-time contract can itself supply its nominal reference. A
 // part-time contract never becomes one FTE just because its own week is full.
 if(contract.working_time_type==='full_time'&&(contract.activity_rate==null||contract.activity_rate===1))return workDay(contract,date,schedules);
 return null;
}
/** Gross full-time reference over the same applicable contract/calendar period.
 * Individual absences reduce the numerator, never this reference denominator. */
export function resourceFullTimeReference(person:ResourcePerson,start:string,end:string,sources:ResourceSources){return measureResourceCapacity(person,start,end,sources,true);}
/** The canonical staffing view counts planned/confirmed/active assignments as
 * assigned load. It is NOT a distinct project-task plan or actual time record. */
export function resourceAssignedLoad(person:ResourcePerson,start:string,end:string,assignments:readonly ResourceAssignment[],sources:ResourceSources,fullRangeCache?:Map<ResourceAssignment,number|null>):number|null {
  let total=0;
  dates(start,end);
  for(const row of assignments.filter(a=>a.employee_id===person.id&&['planned','confirmed','active'].includes(a.assignment_status))){
    try{dates(row.start_date,row.end_date);}catch{return null;}
    if(row.start_date>end||row.end_date<start)continue;
    if(row.planned_hours===null||!Number.isFinite(row.planned_hours)||row.planned_hours<0)return null;
    if(start<=row.start_date&&end>=row.end_date){total+=row.planned_hours;continue;}
    // Distribution uses gross scheduled hours, not absences (which would silently
    // shift booked work away from days of absence and conceal conflicts).
    let full=fullRangeCache?.get(row);
    if(full===undefined){full=resourceCapacity(person,row.start_date,row.end_date,{...sources,absences:[]}).gross;fullRangeCache?.set(row,full);}
    const overlap=resourceCapacity(person,start>row.start_date?start:row.start_date,end<row.end_date?end:row.end_date,{...sources,absences:[]}).gross;
    if(full===null||overlap===null||full===0){if(row.planned_hours===0)continue;return null;}
    total+=row.planned_hours*overlap/full;
  }
  return total;
}
/** Recorded approved duration is unknown when any contributing value is invalid. */
export function resourceRecordedTimeTotal(entries:readonly Pick<ResourceTimeEntry,'hours'>[]) {
  if(!entries.length||entries.some(entry=>!Number.isFinite(entry.hours)||entry.hours<0))return null;
  const total=entries.reduce((sum,entry)=>sum+entry.hours,0);
  return Number.isFinite(total)?total:null;
}

export function resourceActualLoad(personId:string,start:string,end:string,entries:readonly ResourceTimeEntry[]) {
  dates(start,end);
  const approved=entries.filter(e=>e.employee_id===personId&&e.entry_date>=start&&e.entry_date<=end&&['manager_approved','hr_approved'].includes(e.status));
  return {actual:resourceRecordedTimeTotal(approved),entries:approved.length};
}
export function resourceWorkload(person:ResourcePerson,start:string,end:string,sources:ResourceSources,assignments:readonly ResourceAssignment[],entries:readonly ResourceTimeEntry[]) {
  const capacity=resourceCapacity(person,start,end,sources),assigned=resourceAssignedLoad(person,start,end,assignments,sources),actual=resourceActualLoad(person.id,start,end,entries);
  const balance=capacity.capacity===null||assigned===null?null:capacity.capacity-assigned;
  return {...capacity,planned:null,assigned,actual:actual.actual,actualEntries:actual.entries,availability:balance,overload:balance===null?null:Math.max(-balance,0),utilization:capacity.capacity===null||capacity.capacity===0||assigned===null?null:assigned/capacity.capacity*100};
}
export function isEligibleEmployee(employee:Readonly<{is_active:boolean;employment_status:string}>) {
  return employee.is_active && new Set(['preboarding','probation','active','notice_period']).has(employee.employment_status);
}

export function addDays(date: Date, days: number) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

export function getPeriodToken(value: string | null | undefined) {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (
    normalized.includes("morning") ||
    normalized.includes("matin") ||
    normalized === "am" ||
    normalized === "first_half" ||
    normalized === "first-half"
  ) {
    return "morning";
  }

  if (
    normalized.includes("afternoon") ||
    normalized.includes("apres") ||
    normalized === "pm" ||
    normalized === "second_half" ||
    normalized === "second-half"
  ) {
    return "afternoon";
  }

  if (
    normalized.includes("full") ||
    normalized.includes("journee") ||
    normalized.includes("day") ||
    normalized === "all_day"
  ) {
    return "full";
  }

  return "full";
}

export function toDate(value: string) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

