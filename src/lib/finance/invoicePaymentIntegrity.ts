import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export type FinanceInvoicePaymentIntegrityError=
 |'payment_invoice_reference'
 |'payment_invoice_amount'
 |'payment_amount_negative'
 |'invoice_date_invalid'
 |'invoice_date_future'
 |'invoice_due_before_invoice';

type FinanceInvoicePaymentDraft=Readonly<{
 invoiceReference:unknown;
 invoiceDate:unknown;
 invoiceDueDate:unknown;
 invoiced:unknown;
 collected:unknown;
}>;

const text=(value:unknown)=>typeof value==='string'?value.trim():'';
const day=(value:string)=>{try{return dateDay(value);}catch{return null;}};

/** A measured collection must remain attributable to an issued invoice.
 * Partial invoice data without a collection stays editable so it can be repaired.
 * Overcollection is preserved for the existing reconciliation workflow. */
export function financeInvoicePaymentIntegrityError(
 draft:FinanceInvoicePaymentDraft,
 today=new Date().toISOString().slice(0,10),
):FinanceInvoicePaymentIntegrityError|null {
 const invoiceDate=text(draft.invoiceDate),invoiceDueDate=text(draft.invoiceDueDate);
 const invoiceDay=invoiceDate?day(invoiceDate):null,dueDay=invoiceDueDate?day(invoiceDueDate):null,todayDay=day(today);
 if(todayDay===null||invoiceDate&&invoiceDay===null||invoiceDueDate&&dueDay===null)return 'invoice_date_invalid';
 if(invoiceDay!==null&&invoiceDay>todayDay)return 'invoice_date_future';
 if(invoiceDay!==null&&dueDay!==null&&dueDay<invoiceDay)return 'invoice_due_before_invoice';
 const collected=p6MeasuredNumber(draft.collected);
 if(collected!==null&&collected<0)return 'payment_amount_negative';
 if(collected===null||collected<=0)return null;
 if(!text(draft.invoiceReference))return 'payment_invoice_reference';
 const invoiced=p6MeasuredNumber(draft.invoiced);
 return invoiced===null||invoiced<=0?'payment_invoice_amount':null;
}
