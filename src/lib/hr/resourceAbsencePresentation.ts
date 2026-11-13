import type {BusinessTone} from '../business/semantics.ts';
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

