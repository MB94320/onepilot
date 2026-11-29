import {createClient} from '../supabase/client';
import {resourceTimeSaveError, resourceTimeDecisionConfirmed, resourceTimeIsSubmitted, resourceTimeRestorableStatus, resourceTimeCanRestore, resourceTimeCanArchive, resourceTimeSubmissionIssue, timeValidationBatchLimit, type TimeSubmissionEntry, type TimeValidationDecision, type TimeValidationEntry} from './resourceTime';
export type TimeSaveCommand={id:string;expected_updated_at:string|null;values:Record<string,unknown>};
function sendTimeEntries(organizationId:string,commands:TimeSaveCommand[]){
 return createClient().rpc('p6one_hr_save_time_entries' as never,{p_organization_id:organizationId,p_entries:commands} as never);
}

/** One database transaction for a week or a multi-line detail edit. */
export async function saveTimeEntries(organizationId:string,commands:TimeSaveCommand[]) {
 if(!commands.length)throw Error('Aucune saisie modifiée à enregistrer.');
 const result=await sendTimeEntries(organizationId,commands);
 if(result.error){
  throw Error(resourceTimeSaveError(result.error.code,result.error.message));
 }
 return result.data;
}

export async function submitOwnTimeEntry(organizationId:string,selfEmployeeId:string|null,row:TimeSubmissionEntry,submittedAt:string){
 if(resourceTimeSubmissionIssue(row,organizationId,selfEmployeeId))throw Error('TIME_SUBMISSION_DENIED');
 const result=await sendTimeEntries(organizationId,[{id:row.id,expected_updated_at:row.updated_at!,
  values:{status:'submitted',validation_manager_status:'submitted',submitted_at:submittedAt}}]);
 if(result.error) {
  if(result.status>=400&&result.status<500&&result.status!==408) return {rejected:true} as const;
  throw Error('TIME_SUBMISSION_UNCONFIRMED');
 }
 if(!resourceTimeDecisionConfirmed([row.id],result.data))throw Error('TIME_SUBMISSION_UNCONFIRMED');
 return {rejected:false} as const;
}

export async function decideTimeEntries(organizationId:string,rows:readonly TimeValidationEntry[],decision:TimeValidationDecision|'reassigned',comment?:string,targetProjectId?:string) {
 if(!rows.length||rows.some(row=>!resourceTimeIsSubmitted(row)&&!(decision==='reassigned'&&row.validation_manager_status==='rejected'&&row.status==='rejected'&&!row.archived_at))) throw Error('Seuls les pointages soumis et actifs peuvent recevoir cette décision.');
 if(rows.length>timeValidationBatchLimit) throw Error('Affinez le périmètre ou décidez par ligne. Un lot est limité à 62 pointages.');
 if(rows.some(row=>!row.updated_at)) throw Error('Rechargez les pointages pour vérifier leur version.');
 const reason=comment?.trim();
 if((decision!=='approved'&&!reason)||(reason?.length??0)>2000) throw Error('Indiquez un motif de décision de 2 000 caractères maximum.');
 if(decision==='reassigned'&&(!targetProjectId||rows.some(row=>!row.canonical_project_id||row.canonical_project_id===targetProjectId))) throw Error('Sélectionnez un projet différent du projet source.');
 const {data,error}=await createClient().rpc('p6one_hr_decide_time_entries' as never,{
  p_organization_id:organizationId,
  p_entries:rows.map(row=>({id:row.id,expected_updated_at:row.updated_at})),
  p_decision:decision,p_reason:reason??null,p_target_project_id:targetProjectId??null,
 } as never);
 if(error) throw Error(resourceTimeSaveError(error.code,error.message));
 if(!resourceTimeDecisionConfirmed(rows.map(row=>row.id),data)) {
  throw Error('Décision non confirmée pour toutes les lignes. Relisez les états avant de réessayer.');
 }
}

export async function correctOwnRejectedTimeProject(organizationId:string,selfEmployeeId:string|null,row:TimeSubmissionEntry,targetProjectId:string) {
 if(resourceTimeSubmissionIssue(row,organizationId,selfEmployeeId)||row.status!=='rejected'||!targetProjectId||row.canonical_project_id===targetProjectId) {
  throw Error('Choisissez un projet admissible pour votre pointage refusé.');
 }
 const saved=await saveTimeEntries(organizationId,[{id:row.id,expected_updated_at:row.updated_at!,values:{canonical_project_id:targetProjectId}}]);
 if(!resourceTimeDecisionConfirmed([row.id],saved)) throw Error('La correction du projet reste à confirmer. Rechargez le pointage.');
}

export type TimeDecisionHistoryRow={id:string;actor_id:string|null;recorded_at:string;before_state:string|null;after_state:string|null;
 reason:string|null;before_project_id:string|null;after_project_id:string|null;before_hours:number|null;after_hours:number|null;
 before_cost:number|null;after_cost:number|null;before_currency:string|null;after_currency:string|null};

export async function readTimeDecisionHistory(organizationId:string,timeId:string):Promise<TimeDecisionHistoryRow[]> {
 const {data,error}=await createClient().rpc('p6one_hr_time_decision_history' as never,{p_organization_id:organizationId,p_time_id:timeId} as never);
 if(error||!Array.isArray(data)) throw Error('L’historique de ce pointage est indisponible.');
 return data;
}

export async function archiveTimeEntries(organizationId:string,rows:Parameters<typeof resourceTimeCanArchive>[1],archivedAt:string){
 if(!resourceTimeCanArchive(organizationId,rows)||!Number.isFinite(Date.parse(archivedAt)))return 'refused';
 const commands=rows.map(row=>({
  id:row.id,expected_updated_at:row.updated_at!,values:{status:'archived',archived_at:archivedAt},
 }));
 try{
  const result=await sendTimeEntries(organizationId,commands);
  if(result.error){
   if(result.error.message==='RH_TIME_CONCURRENT_UPDATE')return 'conflict';
   if(result.status>=400&&result.status<500&&result.status!==408)return 'refused';
   return 'unconfirmed';
  }
  return resourceTimeDecisionConfirmed(commands.map(row=>row.id),result.data)?'acknowledged':'unconfirmed';
 }catch{return 'unconfirmed';}
}

export async function restoreTimeEntries(organizationId:string,rows:readonly TimeValidationEntry[]) {
 if(!resourceTimeCanRestore(rows)) throw Error('Affinez le périmètre aux pointages archivés dont l’état de validation est connu (62 maximum).');
 const commands=rows.map(row=>({
  id:row.id,expected_updated_at:row.updated_at!,values:{archived_at:null,status:resourceTimeRestorableStatus(row)},
 }));
 const confirmed=await saveTimeEntries(organizationId,commands);
 if(!resourceTimeDecisionConfirmed(commands.map(row=>row.id),confirmed)) {
  throw Error('Réactivation non confirmée pour toutes les lignes. Relisez les états avant de réessayer.');
 }
}
