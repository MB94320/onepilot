/** Stable business dimensions: selecting a unit never selects different series.
 * Project task effort is the dated, per-resource planned source. Needs remain
 * role-level demand. Neither is relabelled as an employee assignment.
 */
export const resourceWorkloadSeries=[
 {key:'capacity',label:'Capacité prévisionnelle nette',color:'#2563eb',source:'Contrat et rythme datés, calendrier applicable, absences approuvées connues à la lecture.',calculation:'Capacité brute − absences applicables. Projection selon les événements connus, distincte de la présence constatée.'},
 {key:'observedCapacity',label:'Capacité réelle reconstituée',color:'#10b981',source:'Même moteur canonique et événements datés, sur une période entièrement écoulée uniquement.',calculation:'Reconstitution de la capacité nette selon les sources disponibles à la date de lecture ; ce n’est ni du Temps travaillé ni une preuve de présence. Période ouverte ou future : mesure non disponible.'},
 {key:'planned',label:'Charge prévisionnelle recensée',color:'#d97706',source:'Heures planifiées des tâches feuilles Projet attribuées à une ressource et datées. Les besoins Staffing restent une demande par rôle/projet.',calculation:'Effort planifié réparti selon le rythme canonique applicable ; parents non recomptés. Plan absent, inaccessible ou incomplet : non disponible, jamais remplacé par l’affecté.'},
 {key:'assigned',label:'Charge affectée',color:'#8b5cf6',source:'Affectations canoniques Projet.',calculation:'Heures engagées réparties selon le rythme applicable sur leur période.'},
 {key:'actual',label:'Charge réelle approuvée recensée',color:'#0ea5e9',source:'Temps canonique approuvé uniquement.',calculation:'Somme des temps approuvés sur la période ; absence de saisie ≠ zéro.'},
 {key:'available',label:'Disponibilité après affectations',color:'#0284c7',source:'Capacité et affectations du même périmètre.',calculation:'Capacité nette − charge affectée ; valeur négative conservée.'},
 {key:'overload',label:'Surcharge individuelle cumulée',color:'#e11d48',source:'Soldes individuels capacité/affectation.',calculation:'Somme des max(affecté − capacité nette, 0), sans compensation entre personnes.'},
] as const;
export type ResourceChartShape='combined'|'bars'|'lines';
/** Short axis/readout only; the selected horizon and full date range remain in
 * controls, tooltip and exported rows. No dataset or period calculation here. */
export type ResourceWorkloadAxisScale='day'|'week'|'month'|'quarter'|'semester'|'year';
export function resourceWorkloadPeriodLabel(from:string,to:string,fallback:string,scale?:ResourceWorkloadAxisScale){
 const parse=(value:string)=>{const date=new Date(value+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;};
 const first=parse(from),last=parse(to);
 if(!first||!last||from>to)return fallback;
 const date=(value:string)=>value.slice(8,10)+'/'+value.slice(5,7);
 // Reporting grain is supplied by the caller. A partial month/week must not
 // silently become a daily bucket; this never changes source period bounds.
 if(scale==='week'){
  const thursday=new Date(first.getTime());
  thursday.setUTCDate(thursday.getUTCDate()+3-((thursday.getUTCDay()+6)%7));
  const yearStart=Date.UTC(thursday.getUTCFullYear(),0,1);
  return 'S'+String(Math.ceil(((thursday.getTime()-yearStart)/86400000+1)/7)).padStart(2,'0');
 }
 if(scale==='month')return new Intl.DateTimeFormat('fr-FR',{month:'short',timeZone:'UTC'}).format(first);
 if(scale==='quarter')return 'T'+(Math.floor(first.getUTCMonth()/3)+1);
 if(scale==='semester')return 'S'+(Math.floor(first.getUTCMonth()/6)+1)+' · '+first.getUTCFullYear();
 if(scale==='year')return String(first.getUTCFullYear());
 if(scale==='day')return date(from);
 if(from===to)return date(from);
 return from.slice(0,7)===to.slice(0,7)?from.slice(8,10)+'–'+date(to):date(from)+'–'+date(to);
}
export function resourceSeriesMark(shape:ResourceChartShape,key:typeof resourceWorkloadSeries[number]['key']){
 return shape==='bars'||(shape==='combined'&&['planned','assigned','actual'].includes(key))?'bar':'line';
}
/** A projection of the already converted canonical capacity, never a second
 * calendar calculation or an invented attendance measure. Today's open day is
 * deliberately not declared complete. Each unit retains the same series. */
export function resourceReconstructedCapacity(value:number|null,from:string,to:string,measurementDate:string){
 const validDate=(date:string)=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
 if(![from,to,measurementDate].every(validDate)||from>to)return {value:null,reason:'Période de reconstitution invalide.'};
 if(to>=measurementDate)return {value:null,reason:'La période n’est pas entièrement écoulée ; aucune capacité réelle future n’est supposée.'};
 if(value===null||!Number.isFinite(value))return {value:null,reason:'Les contrats, calendriers ou événements nécessaires ne sont pas tous renseignés.'};
 return {value,reason:null};
}

export type ResourceWorkloadFocus='loads'|'deltas';
/** Global capacity/assignment balance only. It never replaces the canonical
 * sum of individual overloads, which may coexist with global spare capacity. */
export function resourceWorkloadDeltaBands(capacity:number|null,assigned:number|null,availability?:number|null){
 // A project shows only its own assignment bars, but spare capacity includes every project.
 const committed=availability===undefined?assigned:capacity===null||availability===null?null:capacity-availability;
 if(capacity===null||committed===null||!Number.isFinite(capacity)||!Number.isFinite(committed))return {underloadBand:null,overloadBand:null,underload:null,overload:null};
 const rawBalance=capacity-committed;
 // Arithmetic noise is not a business overload. Retain all material deltas.
 const balance=Math.abs(rawBalance)<=Number.EPSILON*32*Math.max(1,Math.abs(capacity),Math.abs(committed))?0:rawBalance;
 return {underloadBand:balance>0?[committed,capacity] as [number,number]:null,overloadBand:balance<0?[capacity,committed] as [number,number]:null,underload:Math.max(balance,0),overload:Math.max(-balance,0)};
}
export function resourceCombinedSeries(key:typeof resourceWorkloadSeries[number]['key']){return !['available','overload'].includes(key);}

/** View choices never relabel assigned commitments as approved actual Time. */
export type ResourceWorkloadScenario='forecast'|'actual'|'both';
export function resourceScenarioSeries(scenario:ResourceWorkloadScenario,key:typeof resourceWorkloadSeries[number]['key'],showApproved=false){
 if(key==='actual')return scenario!=='forecast'&&showApproved;
 if(key==='capacity'||key==='planned')return scenario!=='actual';
 if(key==='observedCapacity'||key==='assigned')return scenario!=='forecast';
 return false;
}
export function resourceVisibleComparisonBands(focus:ResourceWorkloadFocus,scenario:ResourceWorkloadScenario,hidden:readonly string[]){
 const enabled=focus==='deltas';
 return {
  forecast:enabled&&scenario!=='actual'&&!hidden.includes('capacity')&&!hidden.includes('planned'),
  actual:enabled&&scenario!=='forecast'&&!hidden.includes('observedCapacity')&&!hidden.includes('assigned'),
 };
}
export function resourceWorkloadComparisonBands(row:{capacity:number|null;observedCapacity:number|null;planned:number|null;assigned:number|null;available:number|null;forecastComparable?:boolean|number}){
 const forecast=resourceWorkloadDeltaBands(row.forecastComparable===false||row.forecastComparable===0?null:row.capacity,row.planned);
 // The shaded interval must match the displayed bar/curve. Global availability
 // remains a distinct canonical measure and is never overwritten by this scope gap.
 const actual=resourceWorkloadDeltaBands(row.observedCapacity,row.assigned);
 return {forecastDeltaBand:forecast.underloadBand??forecast.overloadBand,forecastOverloaded:(forecast.overload??0)>0,actualDeltaBand:actual.underloadBand??actual.overloadBand,actualOverloaded:(actual.overload??0)>0,forecastUnderload:forecast.underload,forecastOverload:forecast.overload,actualUnderload:actual.underload,actualOverload:actual.overload};
}
