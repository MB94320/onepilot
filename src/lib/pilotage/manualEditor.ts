import type {Database} from '../supabase/database.types';

type ReportFields=Required<Pick<Database['public']['Tables']['pilotage_reports']['Insert'],
 'title'|'status'|'owner_name'|'report_type'|'frequency'|'period_start'|'period_end'|'reliability_percent'|'executive_summary'|'decisions'|'recommended_actions'>>;
type ObjectiveFields=Required<Pick<Database['public']['Tables']['pilotage_objectives']['Insert'],
 'title'|'status'|'owner_name'|'description'|'strategic_axis'|'priority'|'start_date'|'target_date'|'baseline_value'|'current_value'|'target_value'|'unit'|'confidence_percent'|'management_comment'>>;

export function pilotagePercentInput(value:number|null|undefined) {
 return String(value??60);
}

export function pilotageEditorPayload(mode:'reports',form:Record<string,unknown>):ReportFields;
export function pilotageEditorPayload(mode:'objectives',form:Record<string,unknown>):ObjectiveFields;
export function pilotageEditorPayload(mode:'reports'|'objectives',form:Record<string,unknown>):ReportFields|ObjectiveFields;
export function pilotageEditorPayload(mode:'reports'|'objectives',form:Record<string,unknown>):ReportFields|ObjectiveFields {
 const text=(key:string)=>String(form[key]??'').trim();
 const date=(key:string)=>{
  const value=text(key);
  if(!value)return null;
  const parsed=new Date(value+'T00:00:00Z');
  if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value) {
   throw Error('Saisissez une date valide.');
  }
  return value;
 };
 const numeric=(key:string,percentage=false)=>{
  const value=text(key);
  const parsed=Number(value);
  if(!value||!Number.isFinite(parsed)||percentage&&(parsed<0||parsed>100)){
   throw Error(percentage?'Saisissez un pourcentage entre 0 et 100.':'Renseignez une valeur numérique pour chaque mesure.');
  }
  return parsed;
 };
 const title=text('title');
 if(!title)throw Error('Renseignez le titre.');
 const shared={title,status:text('status'),owner_name:text('owner_name')||null};
 if(mode==='reports'){
  const start=date('period_start'),end=date('period_end');
  if(start&&end&&end<start)throw Error('La fin de période doit suivre son début.');
  return {...shared,report_type:text('report_type'),frequency:text('frequency'),period_start:start,period_end:end,
   reliability_percent:numeric('reliability_percent',true),executive_summary:text('executive_summary')||null,
   decisions:text('decisions')||null,recommended_actions:text('recommended_actions')||null};
 }
 const start=date('start_date'),end=date('target_date');
 if(start&&end&&end<start)throw Error('L’échéance doit suivre le début de l’objectif.');
 return {...shared,description:text('description')||null,strategic_axis:text('strategic_axis'),priority:text('priority'),
  start_date:start,target_date:end,baseline_value:numeric('baseline_value'),current_value:numeric('current_value'),
  target_value:numeric('target_value'),unit:text('unit')||'%',confidence_percent:numeric('confidence_percent',true),
  management_comment:text('management_comment')||null};
}

export function requirePilotageSavedRow(result:{data:{id:string}|null;error:unknown},expectedId?:string) {
 if(result.error||!result.data?.id||expectedId&&result.data.id!==expectedId) {
  throw Error('Modification non confirmée. Relisez le registre avant de réessayer.');
 }
}
