import {resourceTimeIsSubmitted,resourceTimeProjectKey,resourceTimeWeeklyDraftAllowed,type TimeSubmissionEntry,type TimeValidationEntry} from './resourceTime.ts';

export const timeAlertKinds=['submitted','draft','missing-cost'] as const;
export type TimeAlertKind=typeof timeAlertKinds[number];

export function timeAlertKind(value:string):TimeAlertKind|null {
 return timeAlertKinds.find(kind=>kind===value)??null;
}

export function resourceTimeAlertEntry<T extends {id:string;organization_id:string}>(
 rows:readonly T[],values:readonly string[],organizationId:string,
):T|null {
 if(values.length!==1||!values[0])return null;
 const matches=rows.filter(row=>row.id===values[0]);
 return matches.length===1&&matches[0].organization_id===organizationId?matches[0]:null;
}

/** The active draft/refused status filter cannot follow a row into the submitted queue. */
export function submittedTimeAlertSelection(id:string,status:string){
 return {timeAlert:'submitted',timeAlertEntry:id,...(status==='all'?{}:{status:'submitted'})};
}

export type WeeklyDraftReference=Pick<TimeSubmissionEntry,'id'|'canonical_project_id'|'activity_date'|'updated_at'>;

export function weeklyDraftReferences(organizationId:string,employeeId:string,ids:readonly string[],entries:readonly TimeSubmissionEntry[]):WeeklyDraftReference[]{
 if(!organizationId||!employeeId||new Set(ids).size!==ids.length)return [];
 const references:WeeklyDraftReference[]=[];
 for(const id of ids){
  const entry=resourceTimeAlertEntry(entries,[id],organizationId);
  if(!entry||!resourceTimeWeeklyDraftAllowed(organizationId,employeeId,employeeId,entry))return [];
  const {canonical_project_id,activity_date,updated_at}=entry;
  references.push({id,canonical_project_id,activity_date,updated_at});
 }
 return references;
}

export function currentWeeklyDraftRows<T extends TimeSubmissionEntry>(
 organizationId:string,employeeId:string,references:readonly WeeklyDraftReference[],entries:readonly T[],
){
 if(!organizationId||!employeeId||new Set(references.map(reference=>reference.id)).size!==references.length)return [];
 return references.flatMap(reference=>{
  const entry=resourceTimeAlertEntry(entries,[reference.id],organizationId);
  return entry&&entry.canonical_project_id===reference.canonical_project_id&&entry.activity_date===reference.activity_date&&
   entry.updated_at===reference.updated_at&&resourceTimeWeeklyDraftAllowed(organizationId,employeeId,employeeId,entry)?[entry]:[];
 });
}

export function weeklyDraftAlertSelection(entry:TimeSubmissionEntry){
 return {tab:'alerts',timeAlert:'draft',timeAlertEntry:entry.id,status:'draft',resource:entry.employee_id??'all',project:resourceTimeProjectKey(entry),
  search:'',period:'all',currency:'all',valuation:'all',coverage:'all',timeProjectDetail:'',timeResourceSummary:''} as const;
}

export function resourceTimeAlerts<T extends TimeValidationEntry&{cost_currency?:string|null}>(entries:readonly T[],hours:(row:T)=>number,rate:(row:T)=>number){
 const active=entries.filter(row=>!row.archived_at&&row.status!=='archived'&&!row.is_availability_row);
 const worked=active.filter(row=>hours(row)>0);
 return {
  active,
  worked,
  rows:{
   submitted:active.filter(resourceTimeIsSubmitted),
   draft:active.filter(row=>row.validation_manager_status==='draft'||row.validation_manager_status==='rejected'||(row.validation_manager_status==null&&row.status==='draft')),
   'missing-cost':worked.filter(row=>!Number.isFinite(rate(row))||!row.cost_currency?.trim()),
  },
 };
}
