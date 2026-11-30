import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeCollectionsBillingRecordHref,financeProjectScopeTransition} from '../../src/lib/finance/billingCollectionsNavigation.ts';
import {financeReceivableClosureIssue,financeReceivableRegisterAlertMatches,readFinanceReceivableAlert} from '../../src/lib/finance/receivableReconciliation.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const project='11111111-1111-4111-8111-111111111111';
const otherProject='22222222-2222-4222-8222-222222222222';
const period='33333333-3333-4333-8333-333333333333';
const row={status:'written_off',invoiceReference:'INV-42',invoiced:100,collected:40,comment:'',disputeReason:'',
  outstanding:60,outstandingAmount:60,dueDate:'2026-11-01',owner:'Finance',nextReminder:'2026-11-15'};

test('the closure slice includes every unsupported terminal state and no attested or operational row',()=>{
  assert.equal(financeReceivableClosureIssue(row),'writeoff_reason');
  assert.equal(financeReceivableClosureIssue({...row,status:'collected'}),'collected_shortfall');
  assert.equal(financeReceivableClosureIssue({...row,invoiced:null}),'invoice_amount');
  assert.equal(financeReceivableClosureIssue({...row,collected:null}),'collected_amount');
  assert.equal(financeReceivableClosureIssue({...row,comment:'Client liquidé'}),null);
  assert.equal(financeReceivableClosureIssue({...row,status:'due'}),null);
  assert.equal(financeReceivableRegisterAlertMatches(row,'closure','2026-11-14'),true);
  assert.equal(financeReceivableRegisterAlertMatches({...row,comment:'Client liquidé'},'closure','2026-11-14'),false);
  assert.equal(readFinanceReceivableAlert('closure'),'closure');
  assert.equal(readFinanceReceivableAlert('closure&finance_project=foreign'),null);
});

test('closure alert survives F5, exact Billing return and a governed project change without keeping the old row',()=>{
  const defaults={finance_project:'',finance_record:'',finance_alert:'',finance_year:'',finance_view:'pilotage'};
  const start=new URLSearchParams({finance_project:project,finance_record:period,finance_alert:'closure',finance_year:'2026',finance_view:'pilotage'});
  const changed=new URLSearchParams(mergeWorkspaceQuery(start,defaults,financeProjectScopeTransition(otherProject)));
  assert.equal(changed.get('finance_project'),otherProject);
  assert.equal(changed.get('finance_alert'),'closure');
  assert.equal(changed.has('finance_record'),false);
  const billing=new URL(financeCollectionsBillingRecordHref('asteria-industries',project,period,'2026-11-01',start)!,'http://localhost');
  assert.equal(billing.pathname,'/asteria-industries/finance/facturation');
  assert.equal(billing.searchParams.get('finance_alert'),'closure');
  assert.equal(billing.searchParams.get('finance_record'),period);
});

test('the active alert opens the exact filtered period and describes partial closure evidence in both languages',()=>{
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  assert.match(page,/collectionAlerts = \['outstanding','overdue','undated','followup','promise','reconcile','closure'\]/);
  assert.match(page,/invoiceReference:row\.period\.invoice_reference,comment:row\.period\.comment,disputeReason:row\.period\.dispute_reason/);
  assert.match(page,/alert==='closure'\?collectionsCopy\.alerts\.closureObserved\(matchingRows\.length\)/);
  assert.match(page,/alert==='promise'\|\|alert==='closure'\?null/);
  assert.match(page,/setWorkspace\(\{finance_section:'operations',finance_view:'pilotage',finance_alert:alert\}\)/);
  for(const language of ['FR','EN'] as const){
    const copy=getFinanceCollectionsCopy(language);
    assert.ok(copy.alerts.items.closure.title);
    assert.ok(copy.alerts.items.closure.recommendation);
    assert.match(copy.alerts.closureObserved(2),language==='FR'?/2 clôture\(s\) non attestée\(s\)/:/2 unattested closure\(s\)/);
  }
});
