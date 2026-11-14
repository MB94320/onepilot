import {financeInvoiceCollectionsHref,financePeriodSourceHref} from '../business/financePeriods.ts';
import {readFinanceReceivableAlert} from './receivableReconciliation.ts';

export function financeReceivableAlertHref(href:string|null,alert:unknown):string|null{
 if(!href)return null;
 const parsed=readFinanceReceivableAlert(alert);
 if(!parsed)return href;
 const url=new URL(href,'http://p6one.local');
 url.searchParams.set('finance_alert',parsed);
 return `${url.pathname}?${url.searchParams.toString()}`;
}

/** Open the exact receivable selected in Billing, not only its filtered register. */
export function financeBillingCollectionsRecordHref(
 organization:string,projectId:string,periodId:string,periodStart:string,
):string|null{
 const href=financeInvoiceCollectionsHref(organization,projectId,periodId,periodStart);
 if(!href)return null;
 const url=new URL(href,'http://p6one.local');
 url.searchParams.set('finance_record',periodId.toLowerCase());
 return `${url.pathname}?${url.searchParams.toString()}`;
}

/** Return from Collections to the same project financial period in Billing. */
export function financeCollectionsBillingRecordHref(
 organization:string,projectId:string,periodId:string,periodStart:string,
):string|null{
 return financePeriodSourceHref(organization,'facturation',projectId,periodId,periodStart);
}
