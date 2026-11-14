export type ResourceTimeProject = Readonly<{id?:string|null;code:string;name:string;status?:string|null}>;
export type ResourceTimeAssignment = Readonly<{employee_id:string;project_id:string;assignment_status?:string|null;start_date?:string|null;end_date?:string|null}>;

const projectIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A URL selection identifies one group already present in the filtered Time register. */
export function readTimeProjectDetail<T extends {id:string}>(summaries:readonly T[],values:readonly string[]) {
 if(values.length!==1||!values[0].startsWith('summary-'))return null;
 const matches=summaries.filter(summary=>summary.id===values[0]);
 return matches.length===1?matches[0]:null;
}

export type ResourceTimeAvailabilityScope = Readonly<{
 resource:string;
 period:string;
 from?:string;
 to?:string;
}>;

function resourceTimeMatchesPeriod(day:string,period:string,now=new Date()){
 const date=new Date(`${day}T12:00:00`);
 if(period==='current_month')return date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth();
 if(period==='previous_month'){
  const previous=new Date(now.getFullYear(),now.getMonth()-1,1);
  return date.getFullYear()===previous.getFullYear()&&date.getMonth()===previous.getMonth();
 }
 if(period==='current_year')return date.getFullYear()===now.getFullYear();
 if(period==='last_12_months'){
  const threshold=new Date(now);
  threshold.setMonth(now.getMonth()-12);
  return !(date<threshold);
 }
 return true;
}

/** Calendar annotations use the same resource and date scope as the Time detail. */
export function resourceTimeScopeIncludes(scope:ResourceTimeAvailabilityScope,employeeId:string|null|undefined,day:string,now=new Date()){
 return (scope.resource==='all'||scope.resource===employeeId)&&
  (!scope.from||day>=scope.from)&&(!scope.to||day<=scope.to)&&
  resourceTimeMatchesPeriod(day,scope.period,now);
}

/** Resolve the exact project from the same RLS-visible catalogue as the Time register. */
export function resourceTimeProjectSourceHref(orgId:string,organizationId:string,entry:{organization_id:string;canonical_project_id?:string|null},projects:readonly ResourceTimeProject[]){
 const projectId=entry.canonical_project_id;
 if(!orgId||!organizationId||entry.organization_id!==organizationId||!projectId||!projectIdPattern.test(projectId)||!projects.some(project=>project.id===projectId))return null;
 return `/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}`;
}
/** Input is the canonical, RLS-visible project collection of the active tenant.
 * Assignments order the choices; they do not constitute a second permission
 * system or exclude legitimate actual work outside a staffing plan. */
export function resourceTimeProjectChoices<T extends ResourceTimeProject>(projects:readonly T[],assignments:readonly ResourceTimeAssignment[],employeeId:string,from:string,to:string):Array<T|ResourceTimeProject>{
 const preferred=new Set(assignments.filter(row=>row.employee_id===employeeId&&['planned','confirmed','active'].includes(row.assignment_status??'')&&(!row.start_date||row.start_date<=to)&&(!row.end_date||row.end_date>=from)).map(row=>row.project_id));
 const seen=new Set<string>();
 const visible=projects.filter(row=>{if(!row.id||seen.has(row.id))return false;seen.add(row.id);return true;});
 return [...visible.sort((a,b)=>Number(preferred.has(b.id!))-Number(preferred.has(a.id!))||a.code.localeCompare(b.code,'fr')),{id:null,code:'INTERCONTRACT',name:'Intercontrat (hors projet)'}];
}
/** An explicit selection never silently falls back to a different project when
 * its assignment priority or visibility changes between weeks. */
export function resourceTimeProjectSelection<T extends ResourceTimeProject>(choices:readonly T[],key:string){
 return key?choices.find(row=>(row.id??'activity:intercontract')===key):choices[0];
}

/** Planning context only: this is never an authorization decision. The server
 * owns WRITE and independent validation, including a justified unplanned entry. */
export function resourceTimeAssignmentApplicable(assignments:readonly ResourceTimeAssignment[],employeeId:string,projectId:string,date:string){
 return assignments.some(row=>row.employee_id===employeeId&&row.project_id===projectId&&['planned','confirmed','active'].includes(row.assignment_status??'')&&(!row.start_date||row.start_date<=date)&&(!row.end_date||row.end_date>=date));
}
export function resourceTimeProjectClosed(project:ResourceTimeProject|undefined){
 return !!project&&['closed','cancelled','archived'].includes(project.status??'');
}
/** Preserve context only, never hours, comments, identity authority or a grant. */
export function resourceTimeWeekContext(value:string,fallback:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return fallback;
 const date=new Date(value+'T12:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return fallback;
 date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);
}

/** Entered Time and a project's historical resource pool are distinct
 * populations. Keep the latter for operational detail; never present its union
 * as the number of people who recorded actual Time in the filtered dataset. */
export function resourceTimeProjectPopulation(entries:readonly {employee_id?:string|null}[],assignments:readonly ResourceTimeAssignment[],projectId:string|null){
 const enteredEmployeeIds=[...new Set(entries.flatMap(row=>row.employee_id?[row.employee_id]:[]))];
 const linkedEmployeeIds=[...new Set([...enteredEmployeeIds,...(projectId?assignments.filter(row=>row.project_id===projectId).map(row=>row.employee_id):[])])];
 return {enteredEmployeeIds,linkedEmployeeIds,enteredCount:entries.some(row=>!row.employee_id)?null:enteredEmployeeIds.length};
}
