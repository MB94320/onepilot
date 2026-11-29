import {financeCollectionCurrencyCode} from '../finance/collectionCurrencyCoverage.ts';
import {financeReceivableReconciliation} from '../finance/receivableReconciliation.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {assistantProjectId} from './assistantProjectFacts.ts';
import {dateDay} from './calendar.ts';
import {financeInvoiceCollectionsHref, financeReceivable, financeReceivableStatus, type FinancePeriod} from './financePeriods.ts';

export const pulseCollectionPeriodLimit=100;
const previewLimit=6;

type ReceivableState=ReturnType<typeof financeReceivableStatus>['dueState'];
type CollectionSourceRow=FinancePeriod & {
 id:string; project_id:string; organization_id:string; archived_at:null; period_start:string;
};

function exactDay(value:unknown):value is string {
 if(typeof value!=='string')return false;
 try{dateDay(value);return true;}catch{return false;}
}

function record(value:unknown):value is Record<string,unknown>{
 return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

function scopedPeriod(row:unknown,tenant:string,project:string):row is CollectionSourceRow{
 return record(row)&&row.organization_id===tenant&&row.project_id===project&&row.archived_at===null
  &&typeof row.id==='string'&&assistantProjectId(row.id)===row.id&&exactDay(row.period_start);
}

/** Project periods are the source records. Do not present them as unique invoices or sum them. */
export function pulseCollectionExcerpt(rows:unknown, count:number|null, tenant:string, project:string, currency:unknown, today:string){
 if(!Array.isArray(rows)||!exactDay(today)||rows.length>pulseCollectionPeriodLimit||
  (count!==null&&(!Number.isSafeInteger(count)||count<rows.length)))return null;
 const entries=[];
 const seen=new Set<string>();
 let inconsistentBalance=false;
 for(const row of rows){
  if(!scopedPeriod(row,tenant,project)||seen.has(row.id))return null;
  seen.add(row.id);
  const amounts={outstandingAmount:row.outstanding_amount,invoiced:row.invoiced_amount,collected:row.collected_amount};
  const reconciliation=financeReceivableReconciliation(amounts);
  const negative=reconciliation.state==='invalid_amount'||(reconciliation.state==='partial'&&Object.values(amounts).some(value=>{
   const amount=p6MeasuredNumber(value);
   return amount!==null&&amount<0;
  }));
  const balanceUnverified=negative||reconciliation.state==='overcollected'||reconciliation.state==='outstanding_mismatch';
  const receivable=financeReceivable(row);
  if(balanceUnverified){receivable.outstanding=null;inconsistentBalance=true;}
  const {dueState}=financeReceivableStatus(receivable,row.collection_status,today);
  const reference=typeof row.invoice_reference==='string'&&row.invoice_reference.trim()||null;
  if(dueState==='no_balance'||(dueState==='unknown_balance'&&!balanceUnverified&&!reference&&!receivable.dueDate))continue;
  entries.push({id:row.id,periodStart:row.period_start,reference,dueDate:receivable.dueDate,balance:receivable.outstanding,dueState});
 }
 entries.sort((left,right)=>(left.dueDate??'9999-12-31').localeCompare(right.dueDate??'9999-12-31')||left.id.localeCompare(right.id));
 return {tenant,project,currency:financeCollectionCurrencyCode(currency),asOf:today,
  partial:inconsistentBalance||count===null||count>rows.length||entries.length>previewLimit,rows:entries.slice(0,previewLimit)};
}

const states:readonly ReceivableState[]=['overdue','undated','due_today','not_due','unknown_balance'];
function collectionsSource(value:unknown,org:string,tenant:string,project:string){
 if(!record(value)||value.tenant!==tenant||value.project!==project||!exactDay(value.asOf)||typeof value.partial!=='boolean'||
  !Array.isArray(value.rows)||value.rows.length>previewLimit||
  (value.currency!==null&&financeCollectionCurrencyCode(value.currency)!==value.currency))return null;
 const rows=[];
 const seen=new Set<string>();
 for(const row of value.rows){
  if(!record(row)||typeof row.id!=='string'||!exactDay(row.periodStart)||
   (row.reference!==null&&typeof row.reference!=='string')||(row.dueDate!==null&&!exactDay(row.dueDate))||
   (row.balance!==null&&(typeof row.balance!=='number'||!Number.isFinite(row.balance)||row.balance<=0))||
   !states.includes(row.dueState as ReceivableState)||seen.has(row.id))return null;
  const scopedHref=financeInvoiceCollectionsHref(org,project,row.id,row.periodStart);
  if(!scopedHref)return null;
  seen.add(row.id);
  const target=new URL(scopedHref,'https://workspace.invalid');
  target.searchParams.set('finance_record',row.id);
  rows.push({id:row.id,periodStart:row.periodStart,reference:row.reference,dueDate:row.dueDate,balance:row.balance,
   dueState:row.dueState as ReceivableState,href:target.pathname+target.search});
 }
 return {rows,asOf:value.asOf,partial:value.partial,currency:financeCollectionCurrencyCode(value.currency)};
}

export async function readPulseCollectionSource(org:string,tenant:string,project:string,signal:AbortSignal,request:typeof fetch=fetch){
 if(!org||!tenant||assistantProjectId(project)!==project)throw Error('PULSE_COLLECTION_UNAVAILABLE');
 signal.throwIfAborted();
 const response=await request(`/api/organizations/${encodeURIComponent(org)}/documents/assistant-collections?project=${encodeURIComponent(project)}`,
  {cache:'no-store',credentials:'same-origin',signal});
 if(!response.ok)throw Error(response.status===401?'PULSE_COLLECTION_AUTH':response.status===403?'PULSE_COLLECTION_DENIED':'PULSE_COLLECTION_UNAVAILABLE');
 const value:unknown=await response.json();
 signal.throwIfAborted();
 const source=collectionsSource(value,org,tenant,project);
 if(!source)throw Error('PULSE_COLLECTION_UNAVAILABLE');
 return source;
}
