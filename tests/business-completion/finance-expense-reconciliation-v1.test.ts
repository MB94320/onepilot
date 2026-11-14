import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceExpenseCopy} from '../../src/components/finance/financeExpenseCopy.ts';
import {financeExpenseReconciliation} from '../../src/lib/business/financeExpenses.ts';

test('le rapprochement ne certifie ni amount_eur copié ni taux FX par défaut',()=>{
 const foreign=financeExpenseReconciliation({total_amount:24,reimbursable_amount:24},[
  {amount_eur:24,amount_including_tax:20,currency:'USD',exchange_rate:1.2,is_compliant:true,receipt_status:'verified'},
 ]);
 assert.equal(foreign.state,'incomplete');assert.equal(foreign.foreignCurrencyLines,1);assert.equal(foreign.lineTotal,null);
 const missing=financeExpenseReconciliation({total_amount:20,reimbursable_amount:20},[
  {amount_eur:20,amount_including_tax:20,currency:'EUR',exchange_rate:1,is_compliant:null,receipt_status:'verified'},
 ]);
 assert.equal(missing.state,'incomplete');
 assert.equal(missing.lineTotal,20);assert.equal(missing.reimbursableTotal,null);assert.equal(missing.reimbursableVariance,null);assert.equal(missing.unknownComplianceLines,1);
});

test('les libellés FR et EN couvrent chaque état sans mélanger les locales',()=>{
 const fr=getFinanceExpenseCopy('FR'),en=getFinanceExpenseCopy('EN');
 assert.deepEqual(Object.keys(fr.states),Object.keys(en.states));
 assert.equal(fr.states.mismatch,'Écart de total');
 assert.equal(en.states.mismatch,'Total mismatch');
 assert.match(fr.observed(2,5),/2 note/);assert.match(en.observed(2,5),/2 report/);
});

test('la route Notes de frais branche contrôle, couverture, action et fiche sans élargir les droits',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/financeExpenseReconciliation\(row,itemMap\.get\(row\.id\) \?\? \[\]\)/);
 assert.match(page,/summarizeFinanceExpenseReconciliations/);
 assert.match(page,/expenseReviewRows\[0\]/);
 assert.match(page,/setSelected\(expenseReviewRows\[0\]\)/);
 assert.match(page,/selected\.expense\.reconciliation/);
 assert.match(page,/expenseCopy\.coverage/);
  assert.match(page,/expenseReconciliationSummary\.total===0\?'info'/);
 assert.match(page,/requestFinanceArtifactAuthority\(orgId,mode,action\)/);
});
