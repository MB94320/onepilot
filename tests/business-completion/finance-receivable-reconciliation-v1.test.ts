import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeReceivableNeedsReconciliation,financeReceivableReconciliation,financeReceivableReconciliationSummary,financeReceivableRegisterAlertMatches,readFinanceReceivableAlert} from '../../src/lib/finance/receivableReconciliation.ts';

const complete={outstandingAmount:80,invoiced:100,collected:20};
const overcollected={outstandingAmount:0,invoiced:100,collected:120};
const mismatch={outstandingAmount:70,invoiced:100,collected:20};

test('invoice and collection reconciliation reports only fully measured canonical differences',()=>{
 assert.deepEqual(financeReceivableReconciliation(complete),{state:'complete',amount:0,expected:80});
 assert.deepEqual(financeReceivableReconciliation(overcollected),{state:'overcollected',amount:20,expected:0});
 assert.deepEqual(financeReceivableReconciliation(mismatch),{state:'outstanding_mismatch',amount:10,expected:80});
 assert.deepEqual(financeReceivableReconciliation({outstandingAmount:79.99,invoiced:100,collected:20}),{state:'outstanding_mismatch',amount:0.01,expected:80});
 assert.deepEqual(financeReceivableReconciliation({outstandingAmount:null,invoiced:100,collected:20}),{state:'partial',amount:null,expected:null});
 assert.deepEqual(financeReceivableReconciliation({outstandingAmount:0,invoiced:0,collected:0}),{state:'complete',amount:0,expected:0});
 assert.deepEqual(financeReceivableReconciliationSummary([complete,overcollected,mismatch,{outstandingAmount:null,invoiced:100,collected:20}]),{count:2,amount:30,measured:3,unavailable:1});
 assert.deepEqual(financeReceivableReconciliationSummary([{outstandingAmount:null,invoiced:100,collected:20}]),{count:0,amount:null,measured:0,unavailable:1});
 assert.deepEqual(financeReceivableReconciliationSummary([complete]),{count:0,amount:0,measured:1,unavailable:0});
});

test('reconciliation is an exact fail-closed register slice and leaves existing collection alerts intact',()=>{
 const row={...overcollected,outstanding:0,dueDate:'2026-11-01',owner:'Finance',nextReminder:'2026-11-20',status:'due',invoiceReference:'INV-42',comment:'',disputeReason:''};
 assert.equal(readFinanceReceivableAlert('reconcile'),'reconcile');
 assert.equal(readFinanceReceivableAlert('closure'),'closure');
 assert.equal(readFinanceReceivableAlert('overdue'),'overdue');
 assert.equal(readFinanceReceivableAlert('other'),null);
 assert.equal(financeReceivableNeedsReconciliation(row),true);
 assert.equal(financeReceivableRegisterAlertMatches(row,'reconcile','2026-11-14'),true);
 assert.equal(financeReceivableRegisterAlertMatches(row,'outstanding','2026-11-14'),false);
 assert.equal(financeReceivableRegisterAlertMatches({...row,outstandingAmount:null},'reconcile','2026-11-14'),false);
});

test('the active Finance alert persists the reconciliation slice and explains it in FR and EN',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/readFinanceReceivableAlert\(workspace\.finance_alert\)/);
 assert.match(page,/financeReceivableRegisterAlertMatches\(source,alert,asOf\)/);
 assert.match(page,/financeReceivableReconciliationSummary\(scopedRows/);
 assert.match(page,/setWorkspace\(\{finance_view:'pilotage',finance_alert:alert\}\)/);
 assert.match(page,/alert==='reconcile'\|\|alert==='closure'\?'critical'/);
 assert.match(page,/collectionsCopy\.reconciliation\.unavailable/);
 assert.match(page,/collectionMoney\(selectedReconciliation\.expected,selected\.currency\)/);
 assert.match(page,/collectionMoney\(selectedReceivable\.outstandingAmount,selected\.currency\)/);
 for(const language of ['FR','EN'] as const){
  const copy=getFinanceCollectionsCopy(language).alerts;
  assert.ok(copy.items.reconcile.title&&copy.items.reconcile.recommendation);
  assert.match(copy.reconcileObserved(2,'30 €'),language==='FR'?/2 période\(s\).*30/:/2 period\(s\).*30/);
 }
});
