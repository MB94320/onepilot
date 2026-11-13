import { businessDelay,dateDay,type BusinessCalendar } from './calendar.ts';
export type Measurement={value:number|null;availability:'AVAILABLE'|'UNAVAILABLE';reason?:string;sourceCount:number;version:1};
const result=(value:number|null,sourceCount:number,reason?:string):Measurement=>({value,sourceCount,version:1,availability:value===null?'UNAVAILABLE':'AVAILABLE',...(reason?{reason}:{})});
export type DeliveryFact=Readonly<{id:string;tenantId:string;baselineDue:string|null;delivered:string|null;firstTimeRight:boolean|null;archived?:boolean;calendar?:BusinessCalendar|null}>;
/** Delivered cohort, frozen baseline, never a silently replanned denominator. */
export function deliveryMetrics(facts:readonly DeliveryFact[],tenantId:string,start:string,end:string,asOf:string,calendar:BusinessCalendar|null){
  if(!tenantId||facts.some(f=>f.tenantId!==tenantId||f.calendar&&f.calendar.tenantId!==tenantId)||calendar&&calendar.tenantId!==tenantId)throw Error('TENANT_DENIED');
  if(dateDay(start)>dateDay(end)||new Set(facts.map(f=>f.id)).size!==facts.length)throw Error('VALIDATION_ERROR');dateDay(asOf);
  const active=facts.filter(f=>!f.archived);
  active.forEach(f=>{if(f.delivered)dateDay(f.delivered);if(f.baselineDue)dateDay(f.baselineDue);});
  const delivered=active.filter(f=>f.delivered&&f.delivered>=start&&f.delivered<=end&&f.delivered<=asOf);
  const otd=delivered.length&&delivered.every(f=>f.baselineDue)?result(delivered.filter(f=>f.delivered!<=f.baselineDue!).length/delivered.length*100,delivered.length):result(null,delivered.length,'Dates de référence ou livraisons manquantes.');
  const oqd=delivered.length&&delivered.every(f=>f.firstTimeRight!==null)?result(delivered.filter(f=>f.firstTimeRight).length/delivered.length*100,delivered.length):result(null,delivered.length,'Acceptation au premier passage non renseignée.');
  const due=active.filter(f=>f.baselineDue&&f.baselineDue>=start&&f.baselineDue<=end&&f.baselineDue<=asOf);
  const calendarFor=(f:DeliveryFact)=>f.calendar===undefined?calendar:f.calendar;
  const dod=!active.length||!due.length||active.some(f=>!f.baselineDue||!calendarFor(f))?result(null,due.length,'Données, calendrier applicable ou échéance de référence manquante.'):result(due.reduce((n,f)=>n+businessDelay(f.baselineDue!,f.delivered&&f.delivered<asOf?f.delivered:asOf,calendarFor(f)!),0),due.length);
  return {OTD:otd,OQD:oqd,DoD:dod};
}
export type ReceiptFact=Readonly<{tenantId:string;invoiceId:string;invoiceDate:string;receiptDate:string;amount:number}>;
/** Realized invoice-to-cash delay, weighted by positive receipt amounts; not a receivables-stock DSO estimator. */
export function realizedDSO(receipts:readonly ReceiptFact[],tenantId:string):Measurement {
  if(!tenantId||receipts.some(r=>r.tenantId!==tenantId))throw Error('TENANT_DENIED');if(!receipts.length)return result(null,0,'Encaissements liés aux factures non disponibles.');
  let amount=0,weighted=0;for(const r of receipts){const days=dateDay(r.receiptDate)-dateDay(r.invoiceDate);if(days<0||!Number.isFinite(r.amount)||r.amount<=0)throw Error('VALIDATION_ERROR');amount+=r.amount;weighted+=r.amount*days;}return result(weighted/amount,receipts.length);
}
export function invoiceLag(eventDate:string,invoiceDate:string){const days=dateDay(invoiceDate)-dateDay(eventDate);if(days<0)throw Error('VALIDATION_ERROR');return days;}
export function paymentAging(invoiceDate:string,dueDate:string,asOf:string,outstanding:number){if(dateDay(dueDate)<dateDay(invoiceDate)||!Number.isFinite(outstanding)||outstanding<0)throw Error('VALIDATION_ERROR');return {ageDays:Math.max(0,dateDay(asOf)-dateDay(invoiceDate)),overdueDays:outstanding>0?Math.max(0,dateDay(asOf)-dateDay(dueDate)):0,outstanding};}
export function pareto(values:readonly {id:string;label:string;value:number}[]){if(new Set(values.map(v=>v.id)).size!==values.length||values.some(v=>!Number.isFinite(v.value)||v.value<0))throw Error('VALIDATION_ERROR');const rows=[...values].sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id));const total=rows.reduce((n,r)=>n+r.value,0);let sum=0;return rows.map(r=>{sum+=r.value;return {...r,cumulativePercent:total?sum/total*100:null};});}
