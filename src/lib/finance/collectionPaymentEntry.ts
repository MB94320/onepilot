import {financeReceivable} from '../business/financePeriods.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {financeReceivableReconciliation} from './receivableReconciliation.ts';

type PaymentSourceState='available'|'unavailable'|'reconcile'|'closed';

type PaymentRow=Readonly<{
 invoice_reference?:unknown;invoiced_amount?:unknown;collected_amount?:unknown;outstanding_amount?:unknown;outstanding?:unknown;
 invoice_due_date?:unknown;collection_status?:unknown;comment?:unknown;dispute_reason?:unknown;
}>;

export type FinanceCollectionPaymentCapacity=Readonly<{
 state:PaymentSourceState;invoiced:number|null;collected:number|null;outstanding:number|null;
}>;

export type FinanceCollectionPaymentProposal=
 |Readonly<{state:'ready';received:number;nextCollected:number;remaining:number;nextStatus:'collected'|null}>
 |Readonly<{state:Exclude<PaymentSourceState,'available'>|'invalid_payment'|'overpayment'}>;

export type FinancePreparedCollectionPaymentError='amount_changed'|'status_changed'|'scope_changed';

type PreparedPaymentReadback=Readonly<{
 nextCollected:number;remaining:number;nextStatus:'collected'|null;
}>;

function cents(value:unknown){
 const measured=p6MeasuredNumber(value);
 if(measured===null||measured<0)return null;
 const result=Math.round(measured*100);
 return Number.isSafeInteger(result)?result:null;
}

function receivedCents(value:unknown){
 const measured=p6MeasuredNumber(value);
 if(measured===null||measured<=0)return null;
 const scaled=measured*100,rounded=Math.round(scaled);
 return Number.isSafeInteger(rounded)&&Math.abs(scaled-rounded)<1e-8?rounded:null;
}

/**
 * A payment entry is available only on a measured, reconciled open invoice.
 * The financial period stores a cumulative collected amount, not payment
 * events, so no payment date or receipt history is inferred here.
 */
export function financeCollectionPaymentCapacity(row:PaymentRow):FinanceCollectionPaymentCapacity{
 const reference=typeof row.invoice_reference==='string'?row.invoice_reference.trim():'';
 const invoicedCents=cents(row.invoiced_amount),collectedCents=cents(row.collected_amount);
 if(!reference||invoicedCents===null||invoicedCents<=0||collectedCents===null)return {state:'unavailable',invoiced:null,collected:null,outstanding:null};
 const receivable=financeReceivable(row);
 if(receivable.terminalAttested===true)return {state:'closed',invoiced:invoicedCents/100,collected:collectedCents/100,outstanding:0};
 const reconciliation=financeReceivableReconciliation({
  outstandingAmount:receivable.outstanding,invoiced:row.invoiced_amount,collected:row.collected_amount,
 });
 if(reconciliation.state!=='complete')return {state:'reconcile',invoiced:invoicedCents/100,collected:collectedCents/100,outstanding:receivable.outstanding};
 const outstandingCents=cents(receivable.outstanding);
 if(outstandingCents===null)return {state:'unavailable',invoiced:null,collected:null,outstanding:null};
 if(outstandingCents===0)return {state:'closed',invoiced:invoicedCents/100,collected:collectedCents/100,outstanding:0};
 return {state:'available',invoiced:invoicedCents/100,collected:collectedCents/100,outstanding:outstandingCents/100};
}

export function financeCollectionPaymentProposal(row:PaymentRow,received:unknown):FinanceCollectionPaymentProposal{
 const capacity=financeCollectionPaymentCapacity(row);
 if(capacity.state!=='available')return {state:capacity.state};
 const paymentCents=receivedCents(received),outstandingCents=cents(capacity.outstanding),collectedCents=cents(capacity.collected),invoicedCents=cents(capacity.invoiced);
 if(paymentCents===null)return {state:'invalid_payment'};
 if(outstandingCents===null||collectedCents===null||invoicedCents===null)return {state:'unavailable'};
 if(paymentCents>outstandingCents)return {state:'overpayment'};
 const nextCollectedCents=collectedCents+paymentCents;
 if(!Number.isSafeInteger(nextCollectedCents)||nextCollectedCents>invoicedCents)return {state:'overpayment'};
 return {
  state:'ready',received:paymentCents/100,nextCollected:nextCollectedCents/100,
  remaining:(invoicedCents-nextCollectedCents)/100,nextStatus:nextCollectedCents===invoicedCents?'collected':null,
 };
}

/**
 * A payment prepared from a reconciled invoice is a focused command, not a
 * general period edit. Keep its final patch attributable to that preparation:
 * the cumulative collection is exact and only a fully paid invoice may also
 * move to the collected status.
 */
export function financePreparedCollectionPaymentError(
 prepared:Readonly<{nextCollected:number;nextStatus:'collected'|null}>,
 draft:Readonly<{collected:unknown;collectionStatus:unknown}>,
 changedFields:readonly string[],
):FinancePreparedCollectionPaymentError|null{
 const expected=cents(prepared.nextCollected),actual=cents(draft.collected);
 if(expected===null||actual!==expected||!changedFields.includes('collected_amount'))return 'amount_changed';
 if(prepared.nextStatus==='collected'&&draft.collectionStatus!=='collected')return 'status_changed';
 const allowed=new Set(['collected_amount',...(prepared.nextStatus?['collection_status']:[])]);
 return changedFields.some(field=>!allowed.has(field))?'scope_changed':null;
}

/**
 * The command receipt proves the saved revision identity, not its collection
 * semantics. Confirm the focused payment against the freshly RLS-scoped row
 * before closing its draft: the cumulative collection, reconciled balance and
 * terminal state must all describe the payment that was prepared.
 */
export function financePreparedCollectionPaymentReadback(prepared:PreparedPaymentReadback,row:unknown){
 if(!row||typeof row!=='object')return false;
 const source=row as PaymentRow;
 const collected=cents(prepared.nextCollected),remaining=cents(prepared.remaining);
 if(collected===null||remaining===null||cents(source.collected_amount)!==collected
  ||cents(source.outstanding_amount)!==remaining
  ||typeof source.invoice_reference!=='string'||!source.invoice_reference.trim())return false;
 const reconciled=financeReceivableReconciliation({
  outstandingAmount:source.outstanding_amount,invoiced:source.invoiced_amount,collected:source.collected_amount,
 });
 if(reconciled.state!=='complete')return false;
 const status=typeof source.collection_status==='string'?source.collection_status.trim().toLowerCase():'';
 return prepared.nextStatus==='collected'
  ?remaining===0&&status==='collected'
  :remaining>0&&status!=='collected'&&status!=='written_off';
}
