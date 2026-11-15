import {dateDay} from '../business/calendar.ts';
import {financeCollectionClosureError,financeCollectionClosureReason} from './collectionClosure.ts';
import {financeInvoicePaymentIntegrityError} from './invoicePaymentIntegrity.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const month=/^\d{4}-(0[1-9]|1[0-2])$/;
const measuredFields=[
 'baseline_budget','production_amount','actual_cost','purchase_amount','expense_amount',
 'forecast_production_amount','forecast_cost_amount','invoiced_amount','collected_amount','forecast_invoice_amount',
] as const;
const nullableTextFields=['invoice_reference','collection_owner_name','dispute_reason','comment'] as const;
const nullableDateFields=['invoice_date','invoice_due_date','next_reminder_date','forecast_collection_date'] as const;
const collectionStatuses=['not_due','due','reminded','promise_received','disputed','collected','written_off'] as const;
const paymentTerms=[0,30,45,60,90] as const;

export type FinancePeriodCommandPatch=Partial<Record<
 |typeof measuredFields[number]
 |typeof nullableTextFields[number]
 |typeof nullableDateFields[number]
 |'forecast_to_complete'
 |'payment_terms_days'
 |'collection_status',
 number|string|null
>>;

export type FinancePeriodCommand={
 operation:'create'|'update';recordId:string|null;projectId:string;period:string;
 periodStart:string|null;expectedUpdatedAt:string|null;values:FinancePeriodCommandPatch;
};

export type FinancePeriodWriteScope='margins'|'billing'|'cash'|'collections';
const fieldScopes:Record<keyof FinancePeriodCommandPatch,readonly FinancePeriodWriteScope[]>={
 baseline_budget:['margins'],production_amount:['margins'],actual_cost:['margins'],purchase_amount:['margins'],expense_amount:['margins'],
 forecast_production_amount:['margins'],forecast_cost_amount:['margins'],forecast_to_complete:['margins'],
 invoiced_amount:['billing'],forecast_invoice_amount:['billing'],payment_terms_days:['billing'],invoice_reference:['billing'],invoice_date:['billing'],invoice_due_date:['billing'],
 collected_amount:['cash','collections'],collection_status:['collections'],next_reminder_date:['collections'],forecast_collection_date:['collections'],collection_owner_name:['collections'],dispute_reason:['collections'],comment:['collections'],
};

export function financePeriodChangedPatch(values:FinancePeriodCommandPatch,existing?:Readonly<Record<string,unknown>>){
 if(!existing)return {...values};
 const changed=Object.fromEntries(Object.entries(values).filter(([field,value])=>existing[field]!==value)) as FinancePeriodCommandPatch;
 const submittedComment=Object.hasOwn(values,'comment')?values.comment:undefined;
 const submittedDispute=Object.hasOwn(values,'dispute_reason')?values.dispute_reason:undefined;
 const inheritedText=financeCollectionClosureReason(existing.comment,existing.dispute_reason);
 if(submittedComment===submittedDispute&&submittedComment===inheritedText){
  delete changed.comment;
  delete changed.dispute_reason;
 }
 return changed;
}

export function financePeriodRequiredScopes(values:FinancePeriodCommandPatch):FinancePeriodWriteScope[]{
 return [...new Set(Object.keys(values).flatMap(field=>fieldScopes[field as keyof FinancePeriodCommandPatch]??[]))].sort();
}

const object=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const validDate=(value:string)=>{try{dateDay(value);return true;}catch{return false;}};

function parsePatch(value:unknown):FinancePeriodCommandPatch {
 if(!object(value))throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 const allowed=new Set<string>([...measuredFields,...nullableTextFields,...nullableDateFields,'forecast_to_complete','payment_terms_days','collection_status']);
 if(Object.keys(value).some(key=>!allowed.has(key)))throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 const patch:FinancePeriodCommandPatch={};
 for(const field of measuredFields){
  if(!Object.hasOwn(value,field))continue;
  const measured=value[field];
  if(typeof measured!=='number'||!Number.isFinite(measured))throw Error('FINANCE_PERIOD_INVALID_MEASURE');
  patch[field]=measured;
 }
 if(Object.hasOwn(value,'forecast_to_complete')){
  const etc=value.forecast_to_complete;
  if(typeof etc!=='number'||!Number.isFinite(etc)||etc<0)throw Error('FINANCE_PERIOD_ETC_REQUIRED');
  patch.forecast_to_complete=etc;
 }
 if(Object.hasOwn(value,'payment_terms_days')){
  const terms=value.payment_terms_days;
  if(typeof terms!=='number'||!Number.isInteger(terms)||terms<0||terms>365)throw Error('FINANCE_PERIOD_INVALID_PAYMENT_TERMS');
  patch.payment_terms_days=terms;
 }
 if(Object.hasOwn(value,'collection_status')){
  const status=value.collection_status;
  if(typeof status!=='string'||!collectionStatuses.includes(status as typeof collectionStatuses[number]))throw Error('FINANCE_PERIOD_INVALID_COLLECTION_STATUS');
  patch.collection_status=status;
 }
 for(const field of nullableTextFields){
  if(!Object.hasOwn(value,field))continue;
  const raw=value[field];
  if(raw!==null&&typeof raw!=='string')throw Error('FINANCE_PERIOD_INVALID_REQUEST');
  const text=typeof raw==='string'?raw.trim():'';
  const max=field==='comment'||field==='dispute_reason'?4000:160;
  if(text.length>max)throw Error('FINANCE_PERIOD_INVALID_REQUEST');
  patch[field]=text||null;
 }
 for(const field of nullableDateFields){
  if(!Object.hasOwn(value,field))continue;
  const raw=value[field];
  if(raw!==null&&typeof raw!=='string')throw Error('FINANCE_PERIOD_INVALID_DATE');
  const text=typeof raw==='string'?raw.trim():'';
  if(text&&!validDate(text))throw Error('FINANCE_PERIOD_INVALID_DATE');
  patch[field]=text||null;
 }
 return patch;
}

export function parseFinancePeriodCommand(value:unknown):FinancePeriodCommand {
 if(!object(value)||Object.keys(value).some(key=>!['operation','recordId','projectId','period','periodStart','expectedUpdatedAt','values'].includes(key)))throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 const operation=value.operation;
 const projectId=typeof value.projectId==='string'?value.projectId.trim().toLowerCase():'';
 const period=typeof value.period==='string'?value.period.trim():'';
 const recordId=typeof value.recordId==='string'?value.recordId.trim().toLowerCase():null;
 const periodStart=typeof value.periodStart==='string'?value.periodStart.trim():null;
 const expectedUpdatedAt=typeof value.expectedUpdatedAt==='string'?value.expectedUpdatedAt.trim():null;
 if((operation!=='create'&&operation!=='update')||!uuid.test(projectId)||!month.test(period))throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 if(operation==='create'&&(recordId||periodStart||expectedUpdatedAt)||operation==='update'&&(!recordId||!uuid.test(recordId)||!periodStart||!validDate(periodStart)||periodStart.slice(0,7)!==period||!expectedUpdatedAt||!Number.isFinite(Date.parse(expectedUpdatedAt))))throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 const values=parsePatch(value.values);
 if(operation==='create'&&!Object.keys(values).length)throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 return {operation,recordId,projectId,period,periodStart,expectedUpdatedAt,values};
}

export function financePeriodCommandBounds(period:string){
 if(!month.test(period))throw Error('FINANCE_PERIOD_INVALID_REQUEST');
 const [year,currentMonth]=period.split('-').map(Number);
 return {start:`${period}-01`,end:new Date(Date.UTC(year,currentMonth,0)).toISOString().slice(0,10)};
}

export function financePeriodCommandBusinessError(row:Readonly<Record<string,unknown>>,changed?:Readonly<Record<string,unknown>>):string|null {
 const etc=row.forecast_to_complete;
 if((!changed||Object.hasOwn(changed,'forecast_to_complete'))&&(typeof etc!=='number'||!Number.isFinite(etc)||etc<0))return 'FINANCE_PERIOD_ETC_REQUIRED';
 const closureFields=['collection_status','invoice_reference','invoiced_amount','collected_amount','comment','dispute_reason'];
 const closure=!changed||closureFields.some(field=>Object.hasOwn(changed,field))?financeCollectionClosureError({
  status:row.collection_status,invoiceReference:row.invoice_reference,invoiced:row.invoiced_amount,
  collected:row.collected_amount,reason:financeCollectionClosureReason(row.comment,row.dispute_reason),
 }):null;
 if(closure)return `FINANCE_PERIOD_CLOSURE_${closure.toUpperCase()}`;
 const paymentFields=['invoice_reference','invoice_date','invoice_due_date','invoiced_amount','collected_amount'];
 const payment=!changed||paymentFields.some(field=>Object.hasOwn(changed,field))?financeInvoicePaymentIntegrityError({
  invoiceReference:row.invoice_reference,invoiceDate:row.invoice_date,invoiceDueDate:row.invoice_due_date,
  invoiced:row.invoiced_amount,collected:row.collected_amount,
 }):null;
 return payment?`FINANCE_PERIOD_INTEGRITY_${payment.toUpperCase()}`:null;
}

export function financePaymentTermsSupported(value:unknown){
 return typeof value==='number'&&paymentTerms.includes(value as typeof paymentTerms[number]);
}

export type FinancePeriodCommandResponse=
 |{ok:true;recordId:string;updatedAt:string|null}
 |{ok:false;status:number;error:string};

export function financePeriodCommandOutcomeUncertain(result:FinancePeriodCommandResponse){
 return !result.ok&&(result.status>=500||result.status===408||result.error==='FINANCE_PERIOD_COMMAND_UNAVAILABLE');
}

export type FinancePeriodReadbackRow=Readonly<{
 id:unknown;organization_id:unknown;project_id:unknown;period_start:unknown;updated_at:unknown;
 forecast_collection_date?:unknown;
}>;

/** A successful HTTP receipt is not enough to close an operational draft.
 * The caller must re-read the RLS-scoped register and find the exact saved row
 * at the database timestamp returned by the command. A promise date change
 * also requires the stored date (or explicit null) in that same projection. */
export function financePeriodCommandReadback(
 command:FinancePeriodCommand,
 receipt:Extract<FinancePeriodCommandResponse,{ok:true}>,
 organizationId:string,
 rows:readonly FinancePeriodReadbackRow[],
):FinancePeriodReadbackRow|null{
 if(!uuid.test(receipt.recordId)||typeof receipt.updatedAt!=='string'||!Number.isFinite(Date.parse(receipt.updatedAt)))return null;
 if(command.operation==='update'&&receipt.recordId!==command.recordId)return null;
 const expectedPeriodStart=command.operation==='update'?command.periodStart:financePeriodCommandBounds(command.period).start;
 const normalized=(value:unknown)=>typeof value==='string'?value.toLowerCase():'';
 const matchingRows=rows.filter(row=>normalized(row.id)===receipt.recordId.toLowerCase()
  &&normalized(row.organization_id)===organizationId.toLowerCase()
  &&normalized(row.project_id)===command.projectId.toLowerCase()
  &&row.period_start===expectedPeriodStart
  &&row.updated_at===receipt.updatedAt);
 if(matchingRows.length!==1)return null;
 const [confirmed]=matchingRows;
 if(Object.hasOwn(command.values,'forecast_collection_date')
  &&confirmed.forecast_collection_date!==command.values.forecast_collection_date)return null;
 return confirmed;
}

export async function requestFinancePeriodCommand(
 reference:string,command:FinancePeriodCommand,request:typeof fetch=fetch,
):Promise<FinancePeriodCommandResponse>{
 try{
  const response=await request(`/api/organizations/${encodeURIComponent(reference)}/finance/periods`,{
   method:'POST',cache:'no-store',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(command),
  });
  const body=await response.json().catch(()=>null) as Record<string,unknown>|null;
  if(!response.ok)return {ok:false,status:response.status,error:typeof body?.error==='string'?body.error:'FINANCE_PERIOD_COMMAND_UNAVAILABLE'};
  if(body?.ok!==true||typeof body.recordId!=='string'||!uuid.test(body.recordId)||typeof body.updatedAt!=='string'||!Number.isFinite(Date.parse(body.updatedAt)))return {ok:false,status:503,error:'FINANCE_PERIOD_COMMAND_UNAVAILABLE'};
  return {ok:true,recordId:body.recordId,updatedAt:body.updatedAt};
 }catch{return {ok:false,status:503,error:'FINANCE_PERIOD_COMMAND_UNAVAILABLE'};}
}
