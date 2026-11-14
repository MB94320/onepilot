import {test} from 'node:test';
import assert from 'node:assert/strict';
import {confirmFinanceExpenseWrite, financeExpenseLineValues, financeExpenseReconciliation, summarizeFinanceExpenseReconciliations, summarizeFinanceExpenses} from '../../src/lib/business/financeExpenses.ts';
test('les montants et volumes des frais proviennent des notes du périmètre',()=>{
 const result=summarizeFinanceExpenses([
  {month:'2026-10',status:'paid',total:120,reimbursable:115},
  {month:'2026-10',status:'submitted',total:'30',reimbursable:30},
  {month:'2026-11',status:'finance_approved',total:45,reimbursable:45},
 ]);
 assert.equal(result.total,195);assert.equal(result.paid,115);assert.equal(result.count,3);
 assert.equal(result.inReview,1);assert.equal(result.approved,1);
 assert.deepEqual(result.months.map(row=>[row.month,row.total,row.paid]),[['2026-10',150,115],['2026-11',45,0]]);
});
test('absence de notes et montant inconnu restent distincts',()=>{
 assert.deepEqual(summarizeFinanceExpenses([]).months,[]);
 const result=summarizeFinanceExpenses([{month:'2026-10',status:'paid',total:null,reimbursable:''}]);
 assert.equal(result.total,null);assert.equal(result.paid,null);
});

test('l’édition d’une ligne ne remplace pas son mode de paiement historique', () => {
  const stored = {
    id: 'line', payment_method: 'company_card', receipt_url: 'private-reference',
    expense_date: '2026-11-10', nature: 'Repas', justification: '', supplier_name: '', project_id: '',
    amount_excluding_tax: '10', vat_amount: '2.35', amount_including_tax: '12.35', receipt_status: 'received',
  };
  const values = financeExpenseLineValues(stored, { projectId: 'project', clientName: null, billable: false });
  assert.equal(Object.hasOwn(values, 'payment_method'), false);
  assert.equal(Object.hasOwn(values, 'receipt_url'), false);
  assert.equal(Object.hasOwn(values, 'id'), false);
  assert.deepEqual({ ...stored, ...values }, {
    ...stored, justification: null, supplier_name: null, project_id: 'project', client_name: null,
    billable_to_client: false, amount_excluding_tax: 10, vat_amount: 2.35, amount_including_tax: 12.35, amount_eur: 12.35,
  });
});

test('la confirmation exige exactement les lignes attendues, même sans erreur serveur', () => {
  assert.doesNotThrow(() => confirmFinanceExpenseWrite(['a', 'b'], { data: [{ id: 'b' }, { id: 'a' }], error: null }));
  for (const data of [null, [], [{ id: 'a' }], [{ id: 'a' }, { id: 'a' }], [{ id: 'a' }, { id: 'c' }]]) {
    assert.throws(() => confirmFinanceExpenseWrite(['a', 'b'], { data, error: null }), /FINANCE_EXPENSE_WRITE_UNCONFIRMED/);
  }
  assert.throws(() => confirmFinanceExpenseWrite(['a'], { data: [], error: { message: 'permission denied' } }), /permission denied/);
});

test('le rapprochement distingue zéro mesuré, mesure manquante, écart et justificatifs',()=>{
 const reconciled=financeExpenseReconciliation({total_amount:30,reimbursable_amount:20},[
  {amount_eur:10,amount_including_tax:10,currency:'EUR',exchange_rate:1,is_compliant:false,receipt_status:'verified'},
  {amount_eur:20,amount_including_tax:20,currency:'EUR',exchange_rate:1,is_compliant:true,receipt_status:'received'},
 ]);
 assert.equal(reconciled.state,'reconciled');
 assert.equal(reconciled.totalVariance,0);assert.equal(reconciled.reimbursableVariance,0);
 assert.deepEqual(reconciled.receipts,{available:2,missing:0,rejected:0});
 assert.equal(financeExpenseReconciliation({total_amount:0,reimbursable_amount:0},[]).state,'empty');
 assert.equal(financeExpenseReconciliation({total_amount:10,reimbursable_amount:10},[{amount_eur:null,amount_including_tax:null,currency:'EUR',exchange_rate:null,is_compliant:true,receipt_status:'missing'}]).state,'incomplete');
 assert.equal(financeExpenseReconciliation({total_amount:12,reimbursable_amount:12},[{amount_eur:10,amount_including_tax:10,currency:'EUR',is_compliant:true,receipt_status:'verified'}]).state,'mismatch');
 assert.equal(financeExpenseReconciliation({total_amount:10,reimbursable_amount:10},[{amount_eur:10,amount_including_tax:10,currency:'EUR',is_compliant:true,receipt_status:'missing'}]).state,'receipt_gap');
 const coverage=summarizeFinanceExpenseReconciliations([reconciled,financeExpenseReconciliation({total_amount:0,reimbursable_amount:0},[])]);
 assert.deepEqual(coverage,{total:2,empty:1,incomplete:0,mismatch:0,receipt_gap:0,reconciled:1,measuredLines:2,lines:2});
});
