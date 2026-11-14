import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export type FinanceCollectionClosureError=
  |'invoice_reference'
  |'invoice_amount'
  |'collected_amount'
  |'collected_shortfall'
  |'writeoff_balance'
  |'writeoff_reason';

type FinanceCollectionClosureDraft=Readonly<{
  status:unknown;
  invoiceReference:unknown;
  invoiced:unknown;
  collected:unknown;
  reason:unknown;
}>;

/** Terminal collection statuses hide the receivable from operational totals.
 * They therefore require enough measured evidence to support that closure. */
export function financeCollectionClosureError(draft:FinanceCollectionClosureDraft):FinanceCollectionClosureError|null{
  const status=typeof draft.status==='string'?draft.status.trim().toLowerCase():'';
  if(status!=='collected'&&status!=='written_off')return null;
  if(!String(draft.invoiceReference??'').trim())return 'invoice_reference';
  const invoiced=p6MeasuredNumber(draft.invoiced),collected=p6MeasuredNumber(draft.collected);
  if(invoiced===null||invoiced<=0)return 'invoice_amount';
  if(collected===null||collected<0)return 'collected_amount';
  if(status==='collected')return collected<invoiced?'collected_shortfall':null;
  if(collected>=invoiced)return 'writeoff_balance';
  return String(draft.reason??'').trim()?null:'writeoff_reason';
}
