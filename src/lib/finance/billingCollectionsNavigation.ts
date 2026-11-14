import {financeInvoiceCollectionsHref,financePeriodSourceHref,readFinanceProjectScope,readFinanceRecordRequest} from '../business/financePeriods.ts';
import {readFinanceReceivableAlert} from './receivableReconciliation.ts';

const billingFilterParameter='finance_billing_filters';
const billingTextFilters=['finance_search','finance_status'] as const;

/** Changing the Finance project exits every exact row/origin context while
 * retaining independent register filters such as year, status and alert. */
export function financeProjectScopeTransition(projectId:string){
 const normalized=projectId===''?'':readFinanceProjectScope(new URLSearchParams({finance_project:projectId}))?.id??'';
 return {
  finance_project:normalized,finance_invoice:'',finance_period:'',finance_record:'',finance_origin:'',
  finance_report_origin:'',finance_report_project:'',finance_report_filters:'',
  finance_billing_period:'',finance_billing_filters:'',
 } as const;
}

function preserveBillingFilters(target:URLSearchParams,source:Pick<URLSearchParams,'getAll'>|undefined){
 if(!source)return;
 for(const key of billingTextFilters){
  const values=source.getAll(key);
  if(values.length!==1)continue;
  const value=values[0].trim();
  if(!value||value.length>200||/[\u0000-\u001f\u007f]/.test(value))continue;
  if(key==='finance_status'&&!/^[a-z][a-z0-9_-]{0,63}$/i.test(value))continue;
  target.set(key,value);
 }
 const views=source.getAll('finance_view');
 if(views.length===1&&['pilotage','analyses','alerts'].includes(views[0]))target.set('finance_view',views[0]);
 const layouts=source.getAll('finance_layout');
 if(layouts.length===1&&['table','cards'].includes(layouts[0]))target.set('finance_layout',layouts[0]);
 const alerts=source.getAll('finance_alert');
 if(alerts.length===1){
  const alert=readFinanceReceivableAlert(alerts[0]);
  if(alert)target.set('finance_alert',alert);
 }
}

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
 organization:string,projectId:string,periodId:string,periodStart:string,filterContext?:Pick<URLSearchParams,'getAll'>,
):string|null{
 const href=financeInvoiceCollectionsHref(organization,projectId,periodId,periodStart);
 if(!href)return null;
 const url=new URL(href,'http://p6one.local');
 url.searchParams.set('finance_record',periodId.toLowerCase());
 const filters=new URLSearchParams();
 preserveBillingFilters(filters,filterContext);
 if(filterContext)url.searchParams.set(billingFilterParameter,filters.toString());
 return `${url.pathname}?${url.searchParams.toString()}`;
}

/** Return from Collections to the same project financial period in Billing. */
export function financeCollectionsBillingRecordHref(
 organization:string,projectId:string,periodId:string,periodStart:string,filterContext?:Pick<URLSearchParams,'getAll'>,
):string|null{
 const href=financePeriodSourceHref(organization,'facturation',projectId,periodId,periodStart);
 if(!href)return null;
 const url=new URL(href,'http://p6one.local');
 const filters=filterContext?.getAll(billingFilterParameter)??[];
 const hasBillingOrigin=filters.length===1&&filters[0].length<=4096;
 if(hasBillingOrigin)preserveBillingFilters(url.searchParams,new URLSearchParams(filters[0]));
 if(filters.length===0){
  const alerts=filterContext?.getAll('finance_alert')??[];
  const alert=alerts.length===1?readFinanceReceivableAlert(alerts[0]):null;
  if(alert)url.searchParams.set('finance_alert',alert);
 }
 return `${url.pathname}?${url.searchParams.toString()}`;
}

/** Enter the project register when the source is a period without an invoice reference. */
export function financeProjectCollectionsFromBillingHref(
 organization:string,projectId:string,periodId:string,periodStart:string,filterContext:Pick<URLSearchParams,'getAll'>,
):string|null{
 const exact=financeBillingCollectionsRecordHref(organization,projectId,periodId,periodStart,filterContext);
 if(!exact)return null;
 const url=new URL(exact,'http://p6one.local');
 url.searchParams.set('finance_billing_period',periodId.toLowerCase());
 for(const key of ['finance_record','finance_period','finance_year'])url.searchParams.delete(key);
 return url.pathname+'?'+url.searchParams;
}

export function financeProjectCollectionsBillingReturnHref(
 organization:string,
 search:Pick<URLSearchParams,'getAll'>,
 rows:readonly {id:string;project_id:string;period_start:string}[],
):string|null{
 const project=readFinanceProjectScope(search)?.id;
 const origin=readFinanceRecordRequest(new URLSearchParams(
  search.getAll('finance_billing_period').map(value=>['finance_record',value]),
 ))?.id;
 if(!project||!origin)return null;
 const matches=rows.filter(row=>row.id===origin&&row.project_id===project);
 if(matches.length!==1)return null;
 return financeCollectionsBillingRecordHref(organization,project,origin,matches[0].period_start,search);
}
