import {financePeriodSourceHref} from '../business/financePeriods.ts';

export const financeCashReceiptCheck='receipts' as const;
const receiptOrigin='cash-receipt-reconciliation';

export function readFinanceCashReceiptOrigin(search:Pick<URLSearchParams,'getAll'>){
 const values=search.getAll('finance_origin');
 return values.length===1&&values[0]===receiptOrigin;
}

function withReceiptContext(href:string|null,origin:boolean,reopenRecord=true){
 if(!href)return null;
 const url=new URL(href,'http://p6one.local');
 url.searchParams.set('finance_cash_check',financeCashReceiptCheck);
 if(origin)url.searchParams.set('finance_origin',receiptOrigin);
 if(!reopenRecord)url.searchParams.delete('finance_record');
 return `${url.pathname}?${url.searchParams.toString()}`;
}

/** Exact, tenant-local period navigation. The destination still authorizes and
 * resolves the row from its own Finance source. */
export function financeCashReceiptBillingHref(organization:string,projectId:string,periodId:string,periodStart:string){
 return withReceiptContext(financePeriodSourceHref(organization,'facturation',projectId,periodId,periodStart),true);
}

export function financeCashReceiptReturnHref(organization:string,projectId:string,periodId:string,periodStart:string,reopenRecord=true){
 return withReceiptContext(financePeriodSourceHref(organization,'tresorerie',projectId,periodId,periodStart),false,reopenRecord);
}
