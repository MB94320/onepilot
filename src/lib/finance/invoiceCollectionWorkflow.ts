import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {financeCollectionClosureError,financeCollectionClosureReason} from './collectionClosure.ts';

export type FinanceInvoiceCollectionState='issued'|'open'|'settled'|'reconcile'|'closed';

type InvoiceCollectionRow=Readonly<{
  invoice_reference?:unknown;
  invoiced_amount?:unknown;
  collected_amount?:unknown;
  collection_status?:unknown;
  comment?:unknown;
  dispute_reason?:unknown;
}>;

const cents=(value:unknown)=>{
  const measured=p6MeasuredNumber(value);
  return measured===null?null:Math.round(measured*100);
};

/** Classifies only an actually issued invoice. An invoice reference without a
 * measured invoiced amount remains a financial period, not an invoice claim. */
export function financeInvoiceCollectionState(row:InvoiceCollectionRow):FinanceInvoiceCollectionState|null{
  const reference=typeof row.invoice_reference==='string'?row.invoice_reference.trim():'';
  const invoiced=cents(row.invoiced_amount),collected=cents(row.collected_amount);
  if(!reference||invoiced===null||invoiced<0||collected!==null&&collected<0)return null;
  if(collected===null)return 'issued';
  if(collected>invoiced)return 'reconcile';
  const status=typeof row.collection_status==='string'?row.collection_status.trim().toLowerCase():'';
  if(status==='written_off'&&financeCollectionClosureError({
    status,invoiceReference:reference,invoiced:row.invoiced_amount,collected:row.collected_amount,
    reason:financeCollectionClosureReason(row.comment,row.dispute_reason),
  })===null)return 'closed';
  if(invoiced===0)return 'issued';
  if(collected===invoiced)return 'settled';
  return 'open';
}
