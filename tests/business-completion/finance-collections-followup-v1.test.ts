import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeCollectionFollowUpSummary,financeCollectionNeedsFollowUp,financeCollectionsAlertMatches,readFinanceCollectionsAlert} from '../../src/lib/finance/collectionFollowUp.ts';

const today='2026-11-14';
const rows=[
 {outstanding:120,dueDate:'2026-11-01',owner:'',nextReminder:null},
 {outstanding:80,dueDate:'2026-11-02',owner:'Finance',nextReminder:'2026-11-13'},
 {outstanding:50,dueDate:'2026-11-03',owner:'Finance',nextReminder:'2026-11-20'},
 {outstanding:40,dueDate:'2026-11-20',owner:'',nextReminder:null},
 {outstanding:null,dueDate:'2026-11-01',owner:'',nextReminder:null},
 {outstanding:0,dueDate:'2026-11-01',owner:'',nextReminder:null},
];

test('collections follow-up selects only measured overdue balances lacking a future accountable reminder',()=>{
 assert.deepEqual(rows.map(row=>financeCollectionNeedsFollowUp(row,today)),[true,true,false,false,false,false]);
 assert.deepEqual(financeCollectionFollowUpSummary(rows,today),{count:2,amount:200});
 assert.equal(financeCollectionsAlertMatches(rows[0],'followup',today),true);
 assert.equal(financeCollectionsAlertMatches(rows[2],'followup',today),false);
 assert.equal(financeCollectionsAlertMatches(rows[3],'overdue',today),false);
});

test('malformed dates fail closed while a missing or unusable reminder remains actionable',()=>{
 assert.equal(readFinanceCollectionsAlert('followup'),'followup');
 assert.equal(readFinanceCollectionsAlert('overdue'),'overdue');
 assert.equal(readFinanceCollectionsAlert('admin'),null);
 assert.equal(financeCollectionNeedsFollowUp({...rows[0],dueDate:'2026-02-30'},today),false);
 assert.equal(financeCollectionNeedsFollowUp({...rows[0],nextReminder:'not-a-date'},today),true);
 assert.equal(financeCollectionNeedsFollowUp(rows[0],'not-a-date'),false);
});

test('the active alert persists its exact slice and exposes matching bilingual decisions',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/const collectionAlerts = \['outstanding','overdue','undated','followup','promise','reconcile','closure'\]/);
 assert.match(page,/readFinanceReceivableAlert\(workspace\.finance_alert\)/);
 assert.match(page,/financeReceivableRegisterAlertMatches\(source,alert,asOf\)/);
 assert.match(page,/setWorkspace\(\{finance_view:'pilotage',finance_alert:alert\}\)/);
 assert.match(page,/followUpSummary\.count/);
 for(const language of ['FR','EN'] as const){
  const alerts=getFinanceCollectionsCopy(language).alerts;
  assert.ok(alerts.items.followup.title&&alerts.items.followup.recommendation);
  assert.match(alerts.followupObserved(2,'200 €'),language==='FR'?/2 créance\(s\).*200/:/2 receivable\(s\).*200/);
 }
});
