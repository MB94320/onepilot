import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeCashReceiptBillingHref,financeCashReceiptCheck,financeCashReceiptReturnHref,readFinanceCashReceiptOrigin} from '../../src/lib/finance/cashReceiptNavigation.ts';
import {readFinanceInvoiceScope,readFinanceRecordRequest} from '../../src/lib/business/financePeriods.ts';
import {financeReceivableNeedsReconciliation} from '../../src/lib/finance/receivableReconciliation.ts';

const project='11111111-1111-4111-8111-111111111111';
const period='22222222-2222-4222-8222-222222222222';
const start='2026-09-01';

test('cash receipt checks include only measured overcollections and balance mismatches',()=>{
 assert.equal(financeReceivableNeedsReconciliation({outstandingAmount:0,invoiced:100,collected:120}),true);
 assert.equal(financeReceivableNeedsReconciliation({outstandingAmount:70,invoiced:100,collected:20}),true);
 assert.equal(financeReceivableNeedsReconciliation({outstandingAmount:80,invoiced:100,collected:20}),false);
 assert.equal(financeReceivableNeedsReconciliation({outstandingAmount:null,invoiced:100,collected:20}),false);
});

test('cash receipt reconciliation opens and returns to the exact authorized period after F5',()=>{
 const billing=new URL(financeCashReceiptBillingHref('Asteria Industries',project,period,start)!,'http://localhost');
 assert.equal(billing.pathname,'/Asteria%20Industries/finance/facturation');
 assert.equal(readFinanceCashReceiptOrigin(billing.searchParams),true);
 assert.equal(billing.searchParams.get('finance_cash_check'),financeCashReceiptCheck);
 assert.deepEqual(readFinanceInvoiceScope(billing.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(billing.searchParams),{id:period});

 const cash=new URL(financeCashReceiptReturnHref('Asteria Industries',project,period,start)!,'http://localhost');
 assert.equal(cash.pathname,'/Asteria%20Industries/finance/tresorerie');
 assert.equal(cash.searchParams.get('finance_cash_check'),financeCashReceiptCheck);
 assert.deepEqual(readFinanceInvoiceScope(cash.searchParams),{id:period,project,year:'2026'});
 assert.deepEqual(readFinanceRecordRequest(cash.searchParams),{id:period});

 const corrected=new URL(financeCashReceiptReturnHref('Asteria Industries',project,period,start,false)!,'http://localhost');
 assert.equal(corrected.searchParams.get('finance_cash_check'),financeCashReceiptCheck);
 assert.equal(readFinanceRecordRequest(corrected.searchParams),null);
 assert.deepEqual(readFinanceInvoiceScope(corrected.searchParams),{id:period,project,year:'2026'});
});

test('malformed and duplicate receipt origins fail closed',()=>{
 const malformed=new URLSearchParams('finance_origin=https://example.com');
 const duplicate=new URLSearchParams('finance_origin=cash-receipt-reconciliation&finance_origin=cash-receipt-reconciliation');
 assert.equal(readFinanceCashReceiptOrigin(malformed),false);
 assert.equal(readFinanceCashReceiptOrigin(duplicate),false);
 assert.equal(financeCashReceiptBillingHref('',project,period,start),null);
 assert.equal(financeCashReceiptReturnHref('asteria',project,period,'2026-02-30'),null);
});

test('the active Cash workspace filters actionable rows and renders the measured reconciliation in its drawer',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const copy=readFileSync('src/components/finance/financeCollectionsCopy.ts','utf8');
 assert.match(page,/workspace\.finance_cash_check===financeCashReceiptCheck/);
 assert.match(page,/financeReceivableNeedsReconciliation\(source\)/);
 assert.match(page,/requestedSelectedReconciliation\.state==='complete'\?'aligned'/);
 assert.match(page,/requestedSelectedReconciliation\.state==='partial'\?'unverifiable'/);
 assert.match(page,/recordOutsideCashReceiptSlice\?null:requestedSelected/);
 assert.match(page,/reconciliationSummary\.measured>0&&!reconciliationSummary\.unavailable\?"resolved":"info"/);
 assert.match(page,/reconciliationSummary\.measured,reconciliationSummary\.unavailable/);
 assert.match(page,/selected&&\(collectionMode\|\|isBilling\|\|isCash\)/);
 assert.match(page,/financeCashReceiptBillingHref\(orgId,selected\.project_id,selected\.id/);
 assert.match(page,/financeCashReceiptReturnHref\(orgId,selected\.project_id,selected\.id/);
 assert.match(page,/active\?\.id===organizationId&&allowedModules\.includes\('finance'\)/);
 assert.match(copy,/Encaissements à rapprocher/);
 assert.match(copy,/Receipts to reconcile/);
 assert.match(copy,/Période vérifiée et alignée/);
 assert.match(copy,/Période non vérifiable/);
 assert.match(copy,/Aucun alignement ni résolution n’est affirmé/);
 assert.match(copy,/Period checked and aligned/);
 assert.match(copy,/Period cannot be verified/);
 assert.match(copy,/No alignment or resolution is asserted/);
});
