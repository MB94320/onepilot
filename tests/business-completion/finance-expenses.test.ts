import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getFinanceExpenseCopy} from '../../src/components/finance/financeExpenseCopy.ts';
import {confirmFinanceExpenseWrite, financeExpenseDeclaredAmounts, financeExpenseEditorTotal, financeExpenseLineValues, financeExpenseObservationMatches, financeExpenseReconciliation, summarizeFinanceExpenseReconciliations, summarizeFinanceExpenses} from '../../src/lib/business/financeExpenses.ts';
test('les montants et volumes des frais proviennent des notes du périmètre',()=>{
 const result=summarizeFinanceExpenses([
  {month:'2026-10',status:'paid',total:120,reimbursable:115,paidAt:'2026-10-25T13:00:00Z'},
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

test('la synthèse des remboursements exige une date attestée',()=>{
 const report={month:'2026-10',status:'paid',total:30,reimbursable:25};
 for(const paidAt of [null,'','non renseignée']){
  const summary=summarizeFinanceExpenses([{...report,paidAt}]);
  assert.equal(summary.total,30);
  assert.equal(summary.paid,null);
  assert.equal(summary.months[0].paid,null);
 }
 assert.equal(summarizeFinanceExpenses([{...report,paidAt:'2026-10-05T13:00:00Z'}]).paid,25);
});

test('l’édition d’une ligne ne remplace pas son mode de paiement historique', () => {
  const stored = {
    id: 'line', currency: 'EUR', payment_method: 'company_card', receipt_url: 'private-reference',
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

test('recorded foreign and unknown currencies retain stored monetary values on metadata edits',()=>{
 const historical={
  expense_date:'2026-11-10',nature:'Train',justification:'Assignment',supplier_name:'Provider',project_id:'',
  amount_excluding_tax:'60',vat_amount:'10',amount_including_tax:'70',receipt_status:'verified',
 };
 for(const currency of ['USD','',null]){
  const patch=financeExpenseLineValues({...historical,currency},{projectId:null,clientName:null,billable:false});
  for(const field of ['currency','exchange_rate','amount_eur','amount_excluding_tax','vat_amount','amount_including_tax']){
   assert.equal(Object.hasOwn(patch,field),false,field);
  }
  assert.equal(patch.receipt_status,'verified');
  assert.equal(patch.justification,'Assignment');
 }
});

test('the expense editor reports an EUR total only when every line is measured in EUR',()=>{
 const line={currency:'EUR',amount_including_tax:'22.45'};
 assert.equal(financeExpenseEditorTotal([line,{...line,amount_including_tax:'12.11'}]),34.56);
 assert.equal(financeExpenseEditorTotal([line,{...line,currency:'USD'}]),null);
 assert.equal(financeExpenseEditorTotal([line,{...line,currency:null}]),null);
 assert.equal(financeExpenseEditorTotal([line,{...line,amount_including_tax:''}]),null);
 assert.equal(financeExpenseEditorTotal([]),null);
});

test('declared report totals use the same attested EUR scope as the register and charts',()=>{
 const declared={total_amount:75,reimbursable_amount:62};
 const eur={amount_including_tax:75,currency:'EUR',is_compliant:true,receipt_status:'verified'};
 assert.deepEqual(financeExpenseDeclaredAmounts(financeExpenseReconciliation(declared,[eur])),{total:75,reimbursable:62});
 for(const lines of [[],[{...eur,currency:'USD'}],[{...eur,currency:null}],[eur,{...eur,amount_including_tax:null}]]){
  assert.deepEqual(financeExpenseDeclaredAmounts(financeExpenseReconciliation(declared,lines)),{total:null,reimbursable:null});
 }
 assert.deepEqual(financeExpenseDeclaredAmounts(financeExpenseReconciliation(declared,[{...eur,is_compliant:null}])),{total:75,reimbursable:null});
 const page=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 assert.match(page,/\.\.\.financeExpenseDeclaredAmounts\(row\.expense\.reconciliation\)/);
 assert.match(page,/collectionMoney\(line\.amount_including_tax,financeCollectionCurrencyCode\(line\.currency\)\)/);
 assert.match(page,/<ExpenseCharts rows=\{expenseSummary.months\} locale=\{collectionsLocale\} copy=\{expenseCopy\}/);
 assert.equal(getFinanceExpenseCopy('EN').workspace.pilotage,'Register');
 const drawer=page.slice(page.indexOf('{selected && <P6Drawer title={selected.displayName}'));
 assert.match(drawer,/<P6PropertyGrid columns=\{2\}/);
 assert.match(drawer,/<P6DataTable<ExpenseItem> key=\{selected.id\} rows=\{itemMap.get\(selected.id\)\?\?\[\]\}/);
 assert.match(drawer,/canCopy=\{false\} canExport=\{false\}/);
 assert.match(drawer,/value:line=>line.expense_date,[\s\S]*filter:\{kind:'date'\}/);
 assert.equal(getFinanceExpenseCopy('FR').register.emptyLines,'Aucune dépense dans cette note.');
 assert.equal(getFinanceExpenseCopy('EN').register.emptyLines,'No expenses on this report.');
});

test('the live expense editor binds localized fields and preserves unsupported currency amounts',()=>{
 const fr=getFinanceExpenseCopy('FR').editor,en=getFinanceExpenseCopy('EN').editor;
 assert.equal(fr.natures.Train,'Train');
 assert.equal(en.natures.Avion,'Airfare');
 assert.equal(en.statuses.finance_approved,'Finance approved');
 assert.match(en.totalUnavailable,/measured in EUR/);
 assert.match(fr.preserved,/conversion existants sont conservés/);
 const source=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 const editor=source.slice(source.indexOf('expenseForm ? <ResourceFormShell'),source.indexOf('kpis: expenseSummary'));
 assert.match(editor,/submitLabel=\{expenseFormCopy.save\}/);
 assert.match(editor,/readOnly=\{line.currency!=='EUR'\}/);
 assert.match(editor,/expenseDraftTotal===null[\s\S]*expenseFormCopy.totalUnavailable/);
 assert.match(source,/financeExpenseLineValues\(line, lineContext\), currency: 'EUR'/);
});

test('an uncertain save is recognized only by the exact active report and dated lines',()=>{
 const before='2026-11-10T10:00:00Z';
 const after='2026-11-10T10:01:00Z';
 const expected={reportId:'report',organizationId:'tenant',previousReportRevision:before,header:{status:'submitted',employee_id:'employee',manager_comment:null},lines:[
  {id:'eur',previousRevision:before,fields:{currency:'EUR',amount_including_tax:14.5,receipt_status:'verified'}},
  {id:'foreign',previousRevision:null,fields:{currency:'CHF',justification:'Assignment'}},
 ]};
 const report={id:'report',organization_id:'tenant',archived_at:null,updated_at:after,...expected.header};
 const common={report_id:'report',organization_id:'tenant',archived_at:null,updated_at:after};
 const euros={id:'eur',...common,currency:'EUR',amount_including_tax:'14.50',receipt_status:'verified'};
 const foreign={id:'foreign',...common,currency:'CHF',justification:'Assignment',amount_including_tax:27};
 assert.equal(financeExpenseObservationMatches(expected,[report],[foreign,euros]),true);
 for(const reports of [[],[report,report],[{...report,status:'draft'}],[{...report,organization_id:'other'}],[{...report,updated_at:before}],[{...report,archived_at:after}]]){
  assert.equal(financeExpenseObservationMatches(expected,reports,[euros,foreign]),false);
 }
 for(const lines of [[],[euros],[euros,euros],[euros,foreign,{...foreign,id:'removed'}],[euros,{...foreign,organization_id:'other'}],
  [{...euros,updated_at:before},foreign],[{...euros,amount_including_tax:14.51},foreign],
  [euros,{...foreign,report_id:'other-report'}],[euros,{...foreign,currency:'EUR'}],
  [euros,{...foreign,archived_at:after}]]){
  assert.equal(financeExpenseObservationMatches(expected,[report],lines),false);
 }
});

test('live recovery refreshes the permitted register without resubmitting the expense',()=>{
 const page=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 const readback=page.slice(page.indexOf('async function verifyExpenseObservation'),page.indexOf('async function saveExpense'));
 assert.match(readback,/authorizeArtifact\('read'\)/);
 assert.match(readback,/await query\.refetch\(\)/);
 assert.match(readback,/financeExpenseObservationMatches\(expected, fresh\.data\.reports, fresh\.data\.items\)/);
 assert.doesNotMatch(readback,/saveExpense\(|\.(insert|update|upsert|delete)\(/);
 assert.match(page,/<fieldset disabled=\{expenseSaveNeedsReview\}/);
 assert.match(getFinanceExpenseCopy('FR').readback.observed,/reçu de l’écriture initiale reste indisponible/);
 assert.match(getFinanceExpenseCopy('EN').readback.observed,/receipt from the original save is still unavailable/);
});
