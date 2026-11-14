import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeBillingCollectionsRecordHref,financeCollectionsBillingRecordHref,financeReceivableAlertHref} from '../../src/lib/finance/billingCollectionsNavigation.ts';
import {readFinanceInvoiceScope,readFinanceRecordRequest} from '../../src/lib/business/financePeriods.ts';
import {readFinanceReceivableAlert} from '../../src/lib/finance/receivableReconciliation.ts';

const project='11111111-1111-4111-8111-111111111111';
const period='22222222-2222-4222-8222-222222222222';
const periodStart='2026-09-01';
const alerts=['outstanding','overdue','undated','followup','reconcile','closure'] as const;

test('the exact Billing and Collections round trip preserves every governed receivable alert after F5',()=>{
 for(const alert of alerts){
  const collections=new URL(financeReceivableAlertHref(financeBillingCollectionsRecordHref('Asteria Industries',project,period,periodStart),alert)!,'http://localhost');
  assert.equal(collections.pathname,'/Asteria%20Industries/finance/recouvrement');
  assert.equal(readFinanceReceivableAlert(collections.searchParams.get('finance_alert')),alert);
  assert.deepEqual(readFinanceInvoiceScope(collections.searchParams),{id:period,project,year:'2026'});
  assert.deepEqual(readFinanceRecordRequest(collections.searchParams),{id:period});

  const billing=new URL(financeCollectionsBillingRecordHref('Asteria Industries',project,period,periodStart,collections.searchParams)!,'http://localhost');
  assert.equal(billing.pathname,'/Asteria%20Industries/finance/facturation');
  assert.equal(readFinanceReceivableAlert(billing.searchParams.get('finance_alert')),alert);
  assert.deepEqual(readFinanceInvoiceScope(billing.searchParams),{id:period,project,year:'2026'});
  assert.deepEqual(readFinanceRecordRequest(billing.searchParams),{id:period});
 }
});

test('the round trip drops untrusted alert values instead of propagating a raw query',()=>{
 for(const href of [
  financeReceivableAlertHref(financeBillingCollectionsRecordHref('asteria',project,period,periodStart),'overdue&finance_project=foreign'),
  financeReceivableAlertHref(financeCollectionsBillingRecordHref('asteria',project,period,periodStart),'all'),
 ]){
  const url=new URL(href!,'http://localhost');
  assert.equal(url.searchParams.has('finance_alert'),false);
  assert.equal(url.searchParams.get('finance_project'),project);
  assert.equal(url.searchParams.get('finance_record'),period);
 }
});

test('the active drawer passes only its parsed alert context in both directions',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/financeReceivableAlertHref\(financeBillingCollectionsRecordHref\(orgId, selected\.project_id, selected\.id, selected\.period\.period_start,searchParams\),collectionAlert\)/);
 assert.match(page,/const selectedBillingHref = collectionMode[\s\S]*?financeCollectionsBillingRecordHref\(orgId,selected\.project_id,selected\.id,selected\.period\.period_start,searchParams\)/);
 assert.doesNotMatch(page,/financeReceivableAlertHref\(financeCollectionsBillingRecordHref/);
 assert.match(page,/const collectionAlert=.*readFinanceReceivableAlert\(workspace\.finance_alert\)/);
});
