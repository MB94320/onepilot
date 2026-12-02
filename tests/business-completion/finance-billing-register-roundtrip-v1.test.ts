import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeBillingCollectionsRecordHref,financeCollectionsBillingRecordHref,financeProjectCollectionsBillingReturnHref,financeProjectCollectionsFromBillingHref,financeReceivableAlertHref} from '../../src/lib/finance/billingCollectionsNavigation.ts';
import {readFinanceInvoiceScope,readFinanceRecordRequest} from '../../src/lib/business/financePeriods.ts';

const project='11111111-1111-4111-8111-111111111111';
const period='22222222-2222-4222-8222-222222222222';
const start='2026-09-01';

test('Billing and Collections restore the exact invoice together with safe register context',()=>{
 const context=new URLSearchParams({
  finance_search:'Atlas septembre',finance_status:'open',finance_view:'analyses',finance_layout:'cards',
  finance_alert:'overdue',finance_project:project,finance_period:period,finance_year:'2026',returnTo:'https://example.com',
 });
 const collections=new URL(financeReceivableAlertHref(financeBillingCollectionsRecordHref('asteria',project,period,start,context),'overdue')!,'http://localhost');
 const filters=new URLSearchParams(collections.searchParams.get('finance_billing_filters')??'');
 assert.equal(filters.get('finance_search'),'Atlas septembre');
 assert.equal(filters.get('finance_status'),'open');
 assert.equal(filters.get('finance_view'),'analyses');
 assert.equal(filters.get('finance_layout'),'cards');
 assert.equal(filters.get('finance_alert'),'overdue');
 assert.equal(filters.has('finance_project'),false);
 assert.equal(filters.has('finance_period'),false);
 assert.equal(filters.has('returnTo'),false);

 collections.searchParams.set('finance_alert','promise');
 const billing=new URL(financeCollectionsBillingRecordHref('asteria',project,period,start,collections.searchParams)!,'http://localhost');
 assert.deepEqual(readFinanceInvoiceScope(billing.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(billing.searchParams),{id:period});
 assert.equal(billing.searchParams.get('finance_search'),'Atlas septembre');
 assert.equal(billing.searchParams.get('finance_status'),'open');
 assert.equal(billing.searchParams.get('finance_view'),'analyses');
 assert.equal(billing.searchParams.get('finance_layout'),'cards');
 assert.equal(billing.searchParams.get('finance_alert'),'overdue');
 assert.equal(billing.searchParams.has('returnTo'),false);
});

test('ambiguous or malformed stored filters cannot replace the authoritative invoice scope',()=>{
 const collections=new URL(financeBillingCollectionsRecordHref('asteria',project,period,start,new URLSearchParams({finance_search:'Atlas'}))!,'http://localhost');
 collections.searchParams.append('finance_billing_filters','finance_search=Other');
 collections.searchParams.set('finance_alert','promise');
 const repeated=new URL(financeCollectionsBillingRecordHref('asteria',project,period,start,collections.searchParams)!,'http://localhost');
 assert.equal(repeated.searchParams.has('finance_search'),false);
 assert.equal(repeated.searchParams.has('finance_alert'),false);
 assert.deepEqual(readFinanceInvoiceScope(repeated.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(repeated.searchParams),{id:period});

 const forged=new URLSearchParams({finance_billing_filters:new URLSearchParams({
  finance_search:'bad\u0000query',finance_status:'open&finance_project=foreign',finance_view:'external',finance_layout:'grid',finance_alert:'foreign',
  finance_project:'33333333-3333-4333-8333-333333333333',finance_period:'44444444-4444-4444-8444-444444444444',
 }).toString()});
 const safe=new URL(financeCollectionsBillingRecordHref('asteria',project,period,start,forged)!,'http://localhost');
 assert.equal(safe.searchParams.has('finance_search'),false);
 assert.equal(safe.searchParams.has('finance_status'),false);
 assert.equal(safe.searchParams.has('finance_alert'),false);
 assert.equal(safe.searchParams.get('finance_project'),project);
 assert.equal(safe.searchParams.get('finance_period'),period);
 assert.equal(safe.searchParams.get('finance_record'),period);
});

test('an empty Billing alert origin stays empty while a direct Collections entry keeps its current alert',()=>{
 const fromBilling=new URL(financeBillingCollectionsRecordHref('asteria',project,period,start,new URLSearchParams())!,'http://localhost');
 assert.equal(fromBilling.searchParams.has('finance_billing_filters'),true);
 assert.equal(fromBilling.searchParams.get('finance_billing_filters'),'');
 fromBilling.searchParams.set('finance_alert','promise');
 const returnToBilling=new URL(financeCollectionsBillingRecordHref('asteria',project,period,start,fromBilling.searchParams)!,'http://localhost');
 assert.equal(returnToBilling.searchParams.has('finance_alert'),false);

 const direct=new URLSearchParams({finance_alert:'followup'});
 const directBilling=new URL(financeCollectionsBillingRecordHref('asteria',project,period,start,direct)!,'http://localhost');
 assert.equal(directBilling.searchParams.get('finance_alert'),'followup');
 direct.append('finance_alert','overdue');
 const ambiguousDirect=new URL(financeCollectionsBillingRecordHref('asteria',project,period,start,direct)!,'http://localhost');
 assert.equal(ambiguousDirect.searchParams.has('finance_alert'),false);
});

test('the active Finance drawer carries only the governed Billing context in both directions',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/financeBillingCollectionsRecordHref\(orgId, selected\.project_id, selected\.id, selected\.period\.period_start,searchParams\)/);
 assert.match(page,/financeCollectionsBillingRecordHref\(orgId,selected\.project_id,selected\.id,selected\.period\.period_start,searchParams\)/);
 assert.doesNotMatch(page,/financeReceivableAlertHref\(financeCollectionsBillingRecordHref/);
});

test('an unreferenced receivable opens the project register and returns only to its authorized source period',()=>{
 const href=financeProjectCollectionsFromBillingHref('asteria',project,period,start,new URLSearchParams({finance_search:'Atlas'}));
 const register=new URL(href!,'http://localhost');
 assert.equal(register.pathname,'/asteria/finance/recouvrement');
 assert.equal(register.searchParams.get('finance_project'),project);
 assert.equal(readFinanceRecordRequest(register.searchParams),null);
 assert.equal(readFinanceInvoiceScope(register.searchParams),null);
 const row={id:period,project_id:project,period_start:start};
 const back=new URL(financeProjectCollectionsBillingReturnHref('asteria',register.searchParams,[row])!,'http://localhost');
 assert.equal(back.pathname,'/asteria/finance/facturation');
 assert.equal(back.searchParams.get('finance_search'),'Atlas');
 assert.equal(back.searchParams.get('finance_record'),period);
 assert.equal(back.searchParams.has('finance_invoice'),false);
 assert.equal(financeProjectCollectionsBillingReturnHref('asteria',register.searchParams,[]),null);
 assert.equal(financeProjectCollectionsBillingReturnHref('asteria',register.searchParams,[{...row,project_id:period}]),null);
 assert.equal(financeProjectCollectionsBillingReturnHref('asteria',register.searchParams,[row,row]),null);
 register.searchParams.append('finance_billing_period',period);
 assert.equal(financeProjectCollectionsBillingReturnHref('asteria',register.searchParams,[row]),null);
});

test('the invoice table follows the V4 primary order, with unrelated states and dates in the source-period detail',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const primary=page.split(' = inInvoices ? [')[1]?.split('] : inCutOff')[0]??'';
 assert.deepEqual([...primary.matchAll(/key:"([^"]+)"/g)].map(([,key])=>key),[
  'invoice','invoiceStatus','billingRequest','deliveryNote','project','projectTitle','client',
  'invoiceNet','invoiceGross','invoiceDate','invoiceSent','due','paymentDate','collected','outstanding','comment',
 ]);
 assert.match(primary,/key:"due"[^\n]*period\?\.invoice_due_date/);
 assert.match(primary,/key:"invoiceDate"[^\n]*period\?\.invoice_date/);
 for(const key of ['invoiceStatus','billingRequest','deliveryNote','invoiceNet','invoiceGross','invoiceSent','paymentDate']){
  assert.match(primary,new RegExp('key:"'+key+'"[^\\n]*unavailable:true'));
 }
 const sourceDetail=page.split('invoicePeriodDetails: typeof columns = [')[1]?.split('];')[0]??'';
 assert.match(sourceDetail,/key:"status"[^\n]*invoiceRegister\.collection/);
 assert.match(sourceDetail,/key:"expectedCollection"[^\n]*forecast_collection_date/);
 assert.match(page,/actions=\{registerActions\} onSelect=\{setSelected\} selectedId=\{selected\?\.id\} stickyActions/);
 assert.match(page,/exportConfig=\{\{[^\n]*columns:exportColumns\}\}/);
});
