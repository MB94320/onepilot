import type {ResourceTimeEntry} from '../projects/resourceWorkloadEngine';

/** A transport failure cannot prove rollback. Never echo provider diagnostics
 * or invite an uncertain second creation before rereading the canonical rows. */
export function resourceTimeSaveError(code?:string,message?:string){
 if(message==='RH_TIME_CONCURRENT_UPDATE')return 'Cette saisie a changé depuis son ouverture. Rechargez-la avant de réessayer.';
 if(message==='RH_APPROVED_TIME_IMMUTABLE')return 'Une saisie approuvée ne peut plus être modifiée.';
 if(message==='RH_TIME_DAILY_TOTAL_EXCEEDED')return 'Le total de la journée dépasse 24 heures. Vérifiez les autres pointages.';
 if(message==='RH_TIME_UNPLANNED_REASON_REQUIRED')return 'Justifiez le travail hors affectation dans le commentaire de la journée concernée ; la validation reste indépendante.';
 if(message==='RH_TIME_PROJECT_CLOSED')return 'Ce projet est clos ou archivé. Aucune nouvelle saisie n’est permise.';
 if(message==='RH_TIME_SUBMISSION_REQUIRED')return 'Ce pointage doit être soumis avant une décision. Rechargez son état.';
 if(message==='RH_TIME_DECISION_REASON_REQUIRED')return 'Indiquez un motif de décision de 2 000 caractères maximum.';
 if(message==='RH_TIME_TRANSFER_SCOPE_DENIED')return 'Le projet de destination ne relève pas de votre périmètre.';
 if(message==='RH_TIME_TRANSFER_TARGET_REQUIRED')return 'Sélectionnez un projet différent du projet source.';
 if(code==='42501')return 'Vous ne disposez pas de l’autorisation nécessaire pour cette saisie.';
 return 'Sauvegarde non confirmée. Rechargez la période avant de réessayer ; seule la relecture serveur permet de confirmer les lignes enregistrées.';
}

export type CanonicalTimeActivity = Readonly<{
 employee_id:string|null; canonical_project_id?:string|null; activity_date:string;
 total_hours:number|null; validation_manager_status:string|null;
 manager_validated_at:string|null; archived_at?:string|null;
}>;
export type TimeValidationEntry = Pick<CanonicalTimeActivity,'employee_id'|'activity_date'|'canonical_project_id'|'validation_manager_status'|'archived_at'> & {
 id:string; updated_at?:string|null; status?:string|null; is_availability_row?:boolean;
};
export type TimeValidationDecision = 'approved'|'rejected';
export const timeValidationBatchLimit=62;

export function resourceTimeIsSubmitted(row:TimeValidationEntry) {
 return row.validation_manager_status==='submitted' && !row.archived_at && row.status!=='archived' && !row.is_availability_row;
}

export function resourceTimeDecisionRows<T extends TimeValidationEntry>(rows:readonly T[],decision:TimeValidationDecision,selfEmployeeId:string|null,today=new Date().toISOString().slice(0,10)) {
 return rows.filter(row=>resourceTimeIsSubmitted(row) && row.employee_id && row.employee_id!==selfEmployeeId && row.updated_at &&
  (decision==='rejected' || row.activity_date<=today));
}

/** Reopen a batch if any of its reviewed rows changed. */
export function resourceTimeSameDecisionRows(expected:readonly TimeValidationEntry[],current:readonly TimeValidationEntry[]){
 if(!expected.length||expected.length>timeValidationBatchLimit||expected.length!==current.length)return false;
 const versions=new Map(current.map(row=>[row.id,row.updated_at]));
 return versions.size===current.length&&new Set(expected.map(row=>row.id)).size===expected.length&&
  expected.every(row=>!!row.id&&!!row.updated_at&&versions.get(row.id)===row.updated_at);
}

function sameTimeVersion(left:TimeValidationEntry,right:TimeValidationEntry){
 return !!left.updated_at&&left.updated_at===right.updated_at&&left.employee_id===right.employee_id&&left.activity_date===right.activity_date;
}

/** Keep a refusal retry within the reviewed selection and flag lines whose
 * current state is either unreadable, ambiguous or no longer in this scope. */
export function resourceTimeRejectionRemainder<T extends TimeValidationEntry>(
 reviewed:readonly T[],pending:readonly TimeValidationEntry[],canonical:readonly TimeValidationEntry[],selfEmployeeId:string|null,
){
 const eligible=new Map<string,TimeValidationEntry|null>();
 const observed=new Map<string,TimeValidationEntry|null>();
 for(const row of pending)eligible.set(row.id,eligible.has(row.id)?null:row);
 for(const row of canonical)observed.set(row.id,observed.has(row.id)?null:row);
 if(!reviewed.length||reviewed.length>timeValidationBatchLimit||new Set(reviewed.map(row=>row.id)).size!==reviewed.length)
  return {rows:[] as T[],unavailable:reviewed.length};
 const rows:T[]=[];
 let unavailable=0;
 for(const row of reviewed){
  const live=observed.get(row.id);
  const exact=eligible.get(row.id);
  if(live&&live.employee_id===row.employee_id&&live.activity_date===row.activity_date){
   if(exact&&sameTimeVersion(row,exact)&&sameTimeVersion(row,live)&&resourceTimeIsSubmitted(exact)&&resourceTimeIsSubmitted(live)&&live.employee_id&&live.employee_id!==selfEmployeeId){
    rows.push(row);
   }else if(['rejected','approved','manager_approved','hr_approved'].includes(live.validation_manager_status??''))continue;
   else unavailable++;
  }else unavailable++;
 }
 return {rows,unavailable};
}

export type TimeSubmissionEntry=TimeValidationEntry&{
 organization_id:string;finalized_at?:string|null;manager_validated_at?:string|null;
 project_id?:string|null;canonical_project_id?:string|null;activity_type?:string|null;
 total_hours:number|null;purchase_cost?:number|string|null;expense_cost?:number|string|null;
};

export function resourceTimeSubmissionIssue(row:TimeSubmissionEntry,organizationId:string,selfEmployeeId:string|null){
 if(!selfEmployeeId||row.organization_id!==organizationId||row.employee_id!==selfEmployeeId)return 'owner';
 if(row.archived_at||row.is_availability_row||row.finalized_at||row.manager_validated_at||
  !['draft','rejected'].includes(row.status??'')||
  (row.validation_manager_status!==row.status&&!(row.status==='draft'&&row.validation_manager_status==null)))return 'locked';
 if(row.project_id||(!row.canonical_project_id&&row.activity_type!=='intercontract'))return 'source';
 if(row.total_hours===null||!Number.isFinite(row.total_hours)||row.total_hours<0||row.total_hours>24||
  (row.total_hours===0&&!(Number(row.purchase_cost)>0)&&!(Number(row.expense_cost)>0)))return 'empty';
 try{resourceTimeVersionFilter(row);}catch{return 'version';}
}

export function resourceTimeSubmissionReadback(row:TimeSubmissionEntry,submittedAt:string,refreshed:readonly (TimeSubmissionEntry&{submitted_at?:string|null})[],rejected=false){
 const candidates=refreshed.filter(item=>item.id===row.id&&item.organization_id===row.organization_id);
 if(candidates.length!==1)return 'unknown';
 const current=candidates[0];
 if(current.employee_id!==row.employee_id||current.canonical_project_id!==row.canonical_project_id||current.activity_date!==row.activity_date)return 'unknown';
 if(current.updated_at&&current.updated_at!==row.updated_at&&current.submitted_at&&Date.parse(current.submitted_at)===Date.parse(submittedAt)&&
  resourceTimeIsSubmitted(current)&&current.status==='submitted')return 'confirmed';
 if(rejected&&current.updated_at===row.updated_at&&current.status===row.status&&current.validation_manager_status===row.validation_manager_status)return 'unchanged';
 return 'unknown';
}

export function resourceTimeDecisionConfirmed(expected:readonly string[],actual:unknown) {
 return expected.length>0 && Array.isArray(actual) && expected.length===actual.length && new Set(actual).size===actual.length &&
  actual.every(id=>expected.includes(id));
}

/** Match the same version the reviewer opened. Only server-format values enter the filter. */
export function resourceTimeVersionFilter(row:Pick<TimeValidationEntry,'id'|'updated_at'>) {
 const version=row.updated_at;
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(row.id) ||
  !version || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.][0-9]+)?(?:Z|[+-][0-9]{2}:[0-9]{2})$/.test(version) ||
  !Number.isFinite(Date.parse(version))) throw Error('Rechargez les pointages pour vérifier leur version.');
 return 'and(id.eq.'+row.id+',updated_at.eq."'+version+'")';
}

export function resourceTimeWeeklyDraftAllowed(
 organizationId:string,selfEmployeeId:string|null,employeeId:string,entry?:TimeSubmissionEntry,
){
 if(!selfEmployeeId||employeeId!==selfEmployeeId)return false;
 if(!entry)return true;
 if(entry.organization_id!==organizationId||entry.employee_id!==selfEmployeeId||entry.status!=='draft'||
  (entry.validation_manager_status!=null&&entry.validation_manager_status!=='draft')||
  entry.archived_at||entry.is_availability_row||entry.finalized_at||entry.manager_validated_at)return false;
 try{resourceTimeVersionFilter(entry);return true;}catch{return false;}
}

export function resourceTimeWeeklySaveState(mode:'draft'|'next'|'submit',submittedAt:string){
 const status=mode==='draft'?'draft':'submitted';
 return {status,validation_manager_status:status,submitted_at:mode==='draft'?null:submittedAt};
}

type WeeklyTimeCommand={id:string;expected_updated_at:string|null;values:Record<string,unknown>};
const weeklyTimeMeasures=['avv_hours','management_hours','production_hours','rework_hours','training_hours',
 'intercontract_hours','total_hours','purchase_cost','expense_cost'] as const;
type WeeklyTimeReadback=TimeSubmissionEntry&Partial<Record<typeof weeklyTimeMeasures[number],number|string|null>>&{
 submitted_at?:string|null;
 comments?:string|null;
 purchase_currency?:string|null;
 expense_currency?:string|null;
};

/** Confirm the exact weekly batch against the current canonical rows, even without an acknowledgement. */
function resourceTimeWeeklyReadback(
 organizationId:string,commands:readonly WeeklyTimeCommand[],entries:readonly WeeklyTimeReadback[],status:'draft'|'submitted',
){
 if(!organizationId)return false;
 if(!commands.length||new Set(commands.map(command=>command.id)).size!==commands.length)return false;
 return commands.every(command=>{
  const matches=entries.filter(entry=>entry.id===command.id);
  if(matches.length!==1)return false;
  const [entry]=matches;
  const expected=command.values;
  if(entry.organization_id!==organizationId||!entry.employee_id||entry.employee_id!==expected.employee_id||
   entry.archived_at||entry.is_availability_row||entry.manager_validated_at||entry.finalized_at||
   entry.status!==status||entry.validation_manager_status!==status||expected.status!==status||
   expected.validation_manager_status!==status||entry.updated_at===command.expected_updated_at)return false;
  try{resourceTimeVersionFilter(entry);}catch{return false;}
  const sameSubmission=status==='draft'?entry.submitted_at===null&&expected.submitted_at===null
   :typeof expected.submitted_at==='string'&&!!entry.submitted_at&&Date.parse(entry.submitted_at)===Date.parse(expected.submitted_at);
  return sameSubmission&&entry.activity_date===expected.activity_date&&
   entry.canonical_project_id===expected.canonical_project_id&&entry.activity_type===expected.activity_type&&
   weeklyTimeMeasures.every(measure=>entry[measure]!=null&&Number(entry[measure])===expected[measure])&&
   (entry.purchase_currency??null)===expected.purchase_currency&&(entry.expense_currency??null)===expected.expense_currency&&
   (entry.comments??null)===expected.comments;
 });
}

export function resourceTimeWeeklyDraftReadback(organizationId:string,commands:readonly WeeklyTimeCommand[],entries:readonly WeeklyTimeReadback[]){
 return resourceTimeWeeklyReadback(organizationId,commands,entries,'draft');
}

export function resourceTimeWeeklySubmissionReadback(organizationId:string,commands:readonly WeeklyTimeCommand[],entries:readonly WeeklyTimeReadback[]){
 return resourceTimeWeeklyReadback(organizationId,commands,entries,'submitted');
}

type TimeArchiveEntry=TimeValidationEntry&{organization_id:string;finalized_at?:string|null;manager_validated_at?:string|null};

export function resourceTimeCanArchive(organizationId:string,rows:readonly TimeArchiveEntry[]){
 if(!rows.length||rows.length>timeValidationBatchLimit||new Set(rows.map(row=>row.id.toLowerCase())).size!==rows.length)return false;
 return rows.every(row=>{
  if(row.organization_id!==organizationId||!row.employee_id||row.is_availability_row||row.archived_at||row.finalized_at||row.manager_validated_at||
   !['draft','submitted','rejected'].includes(row.status??'')||row.status!==row.validation_manager_status)return false;
  try{resourceTimeVersionFilter(row);return true;}catch{return false;}
 });
}

export function resourceTimeArchiveConfirmed(organizationId:string,rows:readonly TimeArchiveEntry[],archivedAt:string,current:readonly TimeArchiveEntry[]){
 if(!resourceTimeCanArchive(organizationId,rows))return false;
 return rows.every(row=>{
  const matches=current.filter(entry=>entry.id===row.id);
  if(matches.length!==1)return false;
  const [entry]=matches;
  return entry.organization_id===organizationId&&entry.employee_id===row.employee_id&&entry.activity_date===row.activity_date&&
   !!entry.updated_at&&entry.updated_at!==row.updated_at&&entry.status==='archived'&&entry.validation_manager_status===row.validation_manager_status&&
   !!entry.archived_at&&Date.parse(entry.archived_at)===Date.parse(archivedAt);
 });
}

export function resourceTimeRestorableStatus(row:TimeValidationEntry):'draft'|'submitted'|'rejected'|null {
 if(!(row.archived_at||row.status==='archived') || row.is_availability_row || !row.employee_id || !row.updated_at)return null;
 const status=row.validation_manager_status;
 return status==='draft'||status==='submitted'||status==='rejected'?status:null;
}

export function resourceTimeCanRestore(rows:readonly TimeValidationEntry[]) {
 return rows.length>0 && rows.length<=timeValidationBatchLimit && rows.every(row=>resourceTimeRestorableStatus(row)!==null);
}

/** A legacy duplicate must never select an arbitrary row for a weekly edit.
 * The detailed register remains available to inspect each original record. */
export function resourceTimeEditorMatch<T extends {employee_id:string|null;canonical_project_id?:string|null;activity_type?:string|null;activity_date:string;archived_at?:string|null;status?:string|null}>(rows:readonly T[],employeeId:string,projectId:string|null,date:string){
 const matches=rows.filter(row=>row.employee_id===employeeId&&(row.canonical_project_id??null)===projectId&&(projectId!==null||row.activity_type==='intercontract')&&row.activity_date===date&&!row.archived_at&&row.status!=='archived');
 return {entry:matches.length===1?matches[0]:undefined,ambiguous:matches.length>1};
}
/** Legacy labels remain explicitly legacy; they never resolve a canonical UUID. */
export function resourceTimeProjectKey(row:{canonical_project_id?:string|null;project_id?:string|null;project_number?:string|null;activity_type?:string|null}){
 if(row.activity_type==='intercontract'&&!row.canonical_project_id&&!row.project_id)return 'activity:intercontract';
 return row.canonical_project_id?`project:${row.canonical_project_id}`:row.project_id?`legacy:${row.project_id}`:row.project_number?`legacy-label:${row.project_number}`:`activity:${row.activity_type??'unclassified'}`;
}

/** One actual source: canonical Temps. Never add legacy project_time_entries.
 * Legacy project_id references another master: only the explicit canonical link
 * can attribute an actual to a delivery project. Missing hours remain unknown. */
export function resourceTimeEntries(rows:readonly CanonicalTimeActivity[],measurementDate=new Date().toISOString().slice(0,10)):ResourceTimeEntry[] {
 return rows.filter(row=>{
  const approvedOn=row.manager_validated_at?.slice(0,10);
  return row.employee_id&&!row.archived_at&&row.validation_manager_status==='approved'&&
   approvedOn&&row.activity_date<=approvedOn&&approvedOn<=measurementDate;
 })
  .map(row=>({employee_id:row.employee_id!,project_id:row.canonical_project_id??'',entry_date:row.activity_date,hours:row.total_hours??NaN,status:'manager_approved'}));
}
