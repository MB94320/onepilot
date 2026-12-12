import type {BusinessTone} from '../business/semantics.ts';
import {normalizeSearch} from '../p6-ui/search.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {staffingNeedVersionAdvanced} from './staffingNeedReceipt.ts';
import {resourceSourceFailureKind} from './resourceSourceAvailability.ts';

const unavailableAbsenceRegister = 'RH_ABSENCE_REGISTER_SOURCE_UNAVAILABLE';

export function resourceAbsenceRegisterError(message:string,errors:readonly unknown[]){
 const limited=errors.length>0&&errors.every(error=>{
  const kind=resourceSourceFailureKind(error);
  return kind==='schema'||kind==='permission';
 });
 return new Error(message,{cause:limited?unavailableAbsenceRegister:undefined});
}

export function resourceAbsenceProjectionMode({eligible,pending,requestCount,error}:{
 eligible:boolean;pending:boolean;requestCount?:number;error:unknown;
}){
 if(!eligible||pending)return 'hidden';
 if(requestCount!==undefined)return requestCount===0&&!error?'supplement':'hidden';
 return error instanceof Error&&error.cause===unavailableAbsenceRegister?'fallback':'hidden';
}
/** Display the stored unit, never infer days from a missing/unknown value. */
export function resourceAbsenceUnit(value:unknown,compact=false){
 const units:Readonly<Record<string,readonly [string,string]>>={hour:['Heures','h'],day:['Jours','j'],half_day:['Demi-journées','demi-j']};
 const entry=typeof value==='string'?units[value]:undefined;
 return entry?.[compact?1:0]??'Unité non renseignée';
}

/** Known canonical/legacy absence labels only. Organization-specific names are preserved. */
export function resourceAbsenceTypeLabel(value:unknown){
 if(value===null||value===undefined||value==='')return 'Non renseigné';
 const key=String(value).trim().toLowerCase().replace(/[ _-]+/g,' ');
 const labels:Readonly<Record<string,string>>={'annual leave':'Congés payés','paid leave':'Congés payés','sick leave':'Maladie','training':'Formation','unpaid leave':'Sans solde','exceptional leave':'Congé exceptionnel','maternity leave':'Congé maternité','paternity leave':'Congé paternité','compensatory leave':'Récupération','recovery':'Récupération','other':'Autre','marriage':'Mariage','birth':'Naissance','bereavement':'Décès / familial','rtt':'RTT / JRTT'};
 return labels[key]??String(value);
}

/** The manager step is intermediate: this presentation never grants approval. */
export function resourceAbsenceStatusTone(value:unknown):BusinessTone{
 const tones:Readonly<Record<string,BusinessTone>>={draft:'neutral',submitted:'info',manager_approved:'warning',approved:'success',rejected:'danger',cancelled:'neutral'};
 const key=typeof value==='string'?value:'';
 return Object.hasOwn(tones,key)?tones[key]:'neutral';
}

/** A selected balance and its options must share the same covered interval. */
export function resourceEligibleAbsenceBalances<T extends {id:string}>(rows:readonly T[], scope:{employee:string;kind:string;from:string;to:string}) {
 if(!scope.employee||!scope.kind||!scope.from||!scope.to||scope.from>scope.to)return [];
 return rows.filter(row=>{
  const {employee_id,absence_type_id,period_start,period_end}=row as T & Record<string,unknown>;
  return employee_id===scope.employee&&absence_type_id===scope.kind&&
   typeof period_start==='string'&&typeof period_end==='string'&&period_start<=scope.from&&period_end>=scope.to;
 });
}

/** Same period balance as hr_absence_request_overview, with unknown values preserved. */
export function resourceAbsenceBalanceAvailable(row:Readonly<Record<string,unknown>>):number|null{
 const credits=['opening_balance','carried_over_amount','accrued_amount','adjustment_amount'];
 const debits=['consumed_amount','pending_amount'];
 let hundredths=0;
 for(const [fields,sign] of [[credits,1],[debits,-1]] as const){
  for(const field of fields){
   const quantity=p6MeasuredNumber(row[field]);
   if(quantity===null)return null;
   hundredths+=sign*Math.round(quantity*100);
  }
 }
 return hundredths/100;
}

/** Count covered subjects rather than summing balances across different units. */
export function resourceAbsenceBalanceIndicators(rows:readonly Record<string,unknown>[]){
 const employees=new Set<string>();
 const types=new Set<string>();
 const pending=rows.map(row=>{
  if(typeof row.employee_id==='string'&&row.employee_id.trim())employees.add(row.employee_id);
  if(typeof row.absence_type_id==='string'&&row.absence_type_id.trim())types.add(row.absence_type_id);
  return p6MeasuredNumber(row.pending_amount);
 });
 return {
  records:rows.length,
  employees:employees.size,
  types:types.size,
  pending:pending.some(amount=>amount===null)?null:pending.filter(amount=>amount!==null&&amount>0).length,
 };
}

const absenceDecisionStates={
 manager_approve:'manager_approved',hr_approve:'approved',reject:'rejected',cancel:'cancelled',reopen:'draft',
 archive:null,restore:null,
} as const;
export type ResourceAbsenceDecisionAction=keyof typeof absenceDecisionStates;
type AbsenceDecisionScope={
 id:string;organization_id?:unknown;employee_id?:unknown;updated_at?:unknown;status?:unknown;is_archived?:unknown;
 hr_comment?:unknown;manager_comment?:unknown;
};
export type AbsenceDecisionAttempt=Readonly<{row:AbsenceDecisionScope;action:ResourceAbsenceDecisionAction;comment:string}>;

export function resourceAbsenceDecisionAllowed(row:AbsenceDecisionScope,action:ResourceAbsenceDecisionAction,organizationId:string,
 capabilities:{canWrite:boolean;canValidate?:boolean;canApprove?:boolean},fresh:boolean){
 if(!fresh||!capabilities.canWrite||row.organization_id!==organizationId||!row.employee_id||typeof row.updated_at!=='string'
  ||!Number.isFinite(Date.parse(row.updated_at))||typeof row.is_archived!=='boolean')return false;
 if(action==='archive'||action==='restore')return capabilities.canApprove===true&&row.is_archived===(action==='restore');
 if(row.is_archived)return false;
 if(action==='manager_approve')return capabilities.canValidate===true&&row.status==='submitted';
 if(action==='hr_approve'||action==='reject')return (action==='hr_approve'?capabilities.canApprove:capabilities.canValidate)===true
  &&(row.status==='submitted'||row.status==='manager_approved');
 if(action==='reopen')return row.status==='rejected';
 return ['draft','submitted','manager_approved','approved'].includes(String(row.status))
  &&(row.status!=='approved'||capabilities.canApprove===true);
}

export function resourceAbsenceDecisionOutcome(rowId:string,response:{data:unknown;error:{message:string}|null;status:number}){
 if(response.error&&response.status>=400&&response.status<500&&response.status!==408)
  return {state:'refused',message:response.error.message} as const;
 return !response.error&&response.data===rowId?{state:'acknowledged'} as const:{state:'uncertain'} as const;
}

export function resourceAbsenceDecisionReadback<T extends AbsenceDecisionScope>(attempt:AbsenceDecisionAttempt,rows:readonly T[]){
 const matches=rows.filter(row=>row.id===attempt.row.id);
 if(matches.length!==1)return null;
 const [current]=matches;
 const before=attempt.row;
 if(current.organization_id!==before.organization_id||current.employee_id!==before.employee_id
  ||typeof before.updated_at!=='string'||typeof current.updated_at!=='string'
  ||!staffingNeedVersionAdvanced(before.updated_at,current.updated_at))return null;
 const expected=absenceDecisionStates[attempt.action];
 if(expected===null){
  const archived=attempt.action==='archive';
  return current.is_archived===archived&&current.status===before.status?current:null;
 }
 if(current.is_archived!==false||current.status!==expected)return null;
 if((attempt.action==='reject'||attempt.action==='hr_approve')&&current.hr_comment!==attempt.comment
  ||attempt.action==='manager_approve'&&current.manager_comment!==attempt.comment)return null;
 return current;
}

/** The approval queue cannot retain a decided row. Move to the exact visible request and keep unrelated scope. */
export function resourceAbsenceDecisionSelection(row:{id:string;status?:unknown;is_archived?:unknown},statusFilter:string){
 const nextStatus=row.is_archived===true?'archived':typeof row.status==='string'?row.status:'all';
 return {absence_view:'requests',absence_request:row.id,
  ...(nextStatus==='archived'||statusFilter!=='all'&&statusFilter!==nextStatus?{absence_status:nextStatus}:{})};
}

type BalanceScope={resource:string;from:string;to:string;search:string};
const validCalendarDay=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;

export function resourceAbsenceBalanceScope<T extends Record<string,unknown>>(rows:readonly T[],scope:BalanceScope,searchFields:(row:T)=>readonly unknown[]) {
 const {resource,from,to,search}=scope;
 if((from&&!validCalendarDay(from))||(to&&!validCalendarDay(to))||(from&&to&&from>to))return {state:'invalid-period' as const,rows:[]};
 const query=normalizeSearch(search);
 const matching=rows.filter(row=>{
  if(resource!=='all'&&row.employee_id!==resource)return false;
  if((from||to)&&(!validCalendarDay(row.period_start)||!validCalendarDay(row.period_end)||row.period_start>row.period_end||from&&row.period_end<from||to&&row.period_start>to))return false;
  return !query||normalizeSearch(searchFields(row).filter(value=>typeof value==='string').join(' ')).includes(query);
 });
 return {state:'ready' as const,rows:matching};
}

export function resourceAbsenceChartCounts(labels: readonly string[]) {
 const counts = new Map<string,number>();
 for (const label of labels) counts.set(label,(counts.get(label)??0)+1);
 return [...counts].map(([label,count])=>({label,count}));
}
