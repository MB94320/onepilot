import type {BusinessTone} from '../business/semantics.ts';
import {normalizeSearch} from '../p6-ui/search.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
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

