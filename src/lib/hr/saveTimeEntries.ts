import {createClient} from '../supabase/client';
import {resourceTimeSaveError, resourceTimeDecisionConfirmed, resourceTimeVersionFilter, resourceTimeRestorableStatus, resourceTimeCanRestore, resourceTimeCanArchive, resourceTimeSubmissionIssue, timeValidationBatchLimit, type TimeSubmissionEntry, type TimeValidationDecision, type TimeValidationEntry} from './resourceTime';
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

export async function decideTimeEntries(organizationId:string,rows:readonly TimeValidationEntry[],decision:TimeValidationDecision,comment?:string) {
 if(!rows.length) throw Error('Aucun pointage soumis ne peut recevoir cette décision dans le périmètre.');
 if(rows.length>timeValidationBatchLimit) throw Error('Affinez le périmètre ou décidez par ligne. Un lot est limité à 62 pointages.');
 if(rows.some(row=>!row.updated_at)) throw Error('Rechargez les pointages pour vérifier leur version.');

 const ids=rows.map(row=>row.id);
 let confirmed:unknown;
 if(decision==='approved') {
  confirmed=await saveTimeEntries(organizationId,rows.map(row=>({
   id:row.id,expected_updated_at:row.updated_at!,values:{validation_manager_status:decision},
  })));
 } else {
  const reason=comment?.trim();
  if(!reason) throw Error('Indiquez le motif du refus.');
  // The time RPC does not accept manager_rejection_reason. Compare each row's
  // loaded version in one statement; the database still governs authority and audit.
  const versions=rows.map(resourceTimeVersionFilter);
  const {data,error}=await createClient().from('hr_time_activity_entries')
   .update({validation_manager_status:decision,manager_rejection_reason:reason,validation_manager_comment:reason})
   .eq('organization_id',organizationId)
   .eq('validation_manager_status','submitted')
   .neq('status','archived')
   .is('archived_at',null)
   .or(versions.join(','))
   .select('id,validation_manager_status');
  if(error) throw Error(resourceTimeSaveError(error.code,error.message));
  confirmed=data?.filter(row=>row.validation_manager_status===decision)
   .map(row=>row.id);
 }
 if(!resourceTimeDecisionConfirmed(ids,confirmed)) {
  throw Error('Décision non confirmée pour toutes les lignes. Relisez les états avant de réessayer.');
 }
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
