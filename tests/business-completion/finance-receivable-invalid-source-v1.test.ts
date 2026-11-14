import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {
  financeReceivableNeedsReconciliation,
  financeReceivableReconciliation,
  financeReceivableReconciliationSummary,
  financeReceivableRegisterAlertMatches,
} from '../../src/lib/finance/receivableReconciliation.ts';

const historical={outstandingAmount:105,invoiced:100,collected:-5};

test('a historical negative source never becomes a verified zero-gap reconciliation',()=>{
  assert.deepEqual(financeReceivableReconciliation(historical),{state:'invalid_amount',amount:null,expected:null});
  assert.equal(financeReceivableNeedsReconciliation(historical),true);
  for(const row of [
    {outstandingAmount:-1,invoiced:100,collected:20},
    {outstandingAmount:101,invoiced:-1,collected:0},
  ])assert.equal(financeReceivableReconciliation(row).state,'invalid_amount');
});

test('invalid rows stay actionable but never contribute a measured reconciliation amount',()=>{
  const complete={outstandingAmount:80,invoiced:100,collected:20};
  assert.deepEqual(financeReceivableReconciliationSummary([complete,historical]),{
    count:1,amount:null,measured:1,unavailable:1,
  });
  const register={...historical,outstanding:105,dueDate:'2026-11-01',owner:'Finance',nextReminder:'2026-11-20',
    status:'due',forecastCollectionDate:null,invoiceReference:'INV-HIST',comment:'',disputeReason:''};
  assert.equal(financeReceivableRegisterAlertMatches(register,'reconcile','2026-11-14'),true);
});

test('the active drawer qualifies the invalid source in French and English',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  assert.match(page,/selectedReconciliation\?\.state==='invalid_amount'[\s\S]*?collectionsCopy\.reconciliation\.invalid_amount/);
  const fr=getFinanceCollectionsCopy('FR').reconciliation.invalid_amount;
  const en=getFinanceCollectionsCopy('EN').reconciliation.invalid_amount;
  assert.match(fr,/valeur négative/);
  assert.match(en,/negative value/);
  assert.doesNotMatch(fr,/aligné|rapproché/i);
  assert.doesNotMatch(en,/aligned|reconciled/i);
});
