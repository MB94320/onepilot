import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeBillingCollectionsRecordHref,financeCollectionsBillingRecordHref} from '../../src/lib/finance/billingCollectionsNavigation.ts';
import {financeInvoiceScopeMatches,readFinanceInvoiceScope,readFinanceRecordRequest} from '../../src/lib/business/financePeriods.ts';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';

const project='11111111-1111-4111-8111-111111111111';
const period='22222222-2222-4222-8222-222222222222';
const row={id:period,projectId:project,periodStart:'2026-09-01',reference:'INV-2026-42'};

test('Billing opens the exact receivable drawer and keeps its governed scope after F5',()=>{
 const href=financeBillingCollectionsRecordHref('Asteria Industries',project,period,row.periodStart)!;
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,'/Asteria%20Industries/finance/recouvrement');
 assert.deepEqual(readFinanceInvoiceScope(url.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(url.searchParams),{id:period});
 assert.equal(financeInvoiceScopeMatches(readFinanceInvoiceScope(url.searchParams)!,row),true);
 assert.equal(financeBillingCollectionsRecordHref('asteria',project,'INV-42',row.periodStart),null);
 assert.equal(financeBillingCollectionsRecordHref('asteria',project,period,'2026-02-30'),null);
});

test('Collections returns to the same Billing period without an arbitrary return URL',()=>{
 const href=financeCollectionsBillingRecordHref('Nexa Conseil',project,period,row.periodStart)!;
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,'/Nexa%20Conseil/finance/facturation');
 assert.deepEqual(readFinanceInvoiceScope(url.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(url.searchParams),{id:period});
 assert.equal(url.searchParams.has('returnTo'),false);
 assert.equal(financeCollectionsBillingRecordHref('',project,period,row.periodStart),null);
});

test('the active Finance drawer binds the round trip to tenant and Finance module guards in FR and EN',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/financeBillingCollectionsRecordHref\(orgId, selected\.project_id, selected\.id/);
 assert.match(page,/collectionMode && selected\?\.kind === 'period' && selected\.project_id/);
 assert.match(page,/active\?\.id === organizationId && allowedModules\.includes\('finance'\)/);
 assert.match(page,/financeCollectionsBillingRecordHref\(orgId,selected\.project_id,selected\.id/);
 assert.match(page,/collectionsCopy\.invoiceScope\.backToBilling/);
 assert.equal(getFinanceCollectionsCopy('FR').invoiceScope.backToBilling,'Revenir à cette facture');
 assert.equal(getFinanceCollectionsCopy('EN').invoiceScope.backToBilling,'Back to this invoice');
});
