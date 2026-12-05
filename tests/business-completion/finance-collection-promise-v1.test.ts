import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeCollectionsAlertMatches,readFinanceCollectionsAlert} from '../../src/lib/finance/collectionFollowUp.ts';
import {financeCollectionPromiseReason,financeCollectionPromiseSummary} from '../../src/lib/finance/collectionPromise.ts';
import {financePeriodRequiredScopes,parseFinancePeriodCommand} from '../../src/lib/finance/periodCommand.ts';

const today='2026-11-14';
const promise={status:'promise_received',outstanding:120,forecastCollectionDate:'2026-11-20',dueDate:'2026-11-01',owner:'Finance',nextReminder:'2026-11-18'};

test('a measured received promise is actionable only when its expected collection date is missing, invalid or reached',()=>{
 assert.equal(financeCollectionPromiseReason(promise,today),null);
 assert.equal(financeCollectionPromiseReason({...promise,forecastCollectionDate:today},today),'date_due');
 assert.equal(financeCollectionPromiseReason({...promise,forecastCollectionDate:null},today),'missing_date');
 assert.equal(financeCollectionPromiseReason({...promise,forecastCollectionDate:'2026-02-30'},today),'invalid_date');
 assert.equal(financeCollectionPromiseReason({...promise,forecastCollectionDate:'2026-11-14T00:00:00Z'},today),'invalid_date');
 assert.equal(financeCollectionPromiseReason({...promise,status:'due'},today),null);
 assert.equal(financeCollectionPromiseReason({...promise,outstanding:null},today),null);
 assert.equal(financeCollectionPromiseReason({...promise,outstanding:0},today),null);
 assert.equal(financeCollectionPromiseReason(promise,'invalid'),null);
});

test('the promise alert keeps unknown balances out and totals only actionable measured receivables',()=>{
 const rows=[
  {...promise,forecastCollectionDate:null},
  {...promise,outstanding:80,forecastCollectionDate:'2026-11-10'},
  {...promise,outstanding:null,forecastCollectionDate:null},
  promise,
 ];
 assert.deepEqual(financeCollectionPromiseSummary(rows,today),{count:2,measured:3,unavailable:1,total:4});
 assert.equal(readFinanceCollectionsAlert('promise'),'promise');
 assert.equal(financeCollectionsAlertMatches(rows[0],'promise',today),true);
 assert.equal(financeCollectionsAlertMatches(promise,'promise',today),false);
});

test('the active Finance workflow exposes canonical expected collection dates, bilingual alerts and exact-row drill-down',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 assert.match(page,/forecastCollectionDate:row\.period\.forecast_collection_date/);
 assert.match(page,/forecast_collection_date: row\?\.forecast_collection_date \|\| ""/);
 assert.match(page,/changedDraft\('forecast_collection_date'\)\?\{forecast_collection_date:financeForm\.forecast_collection_date\|\|null\}/);
 assert.match(page,/value=\{financeForm\.forecast_collection_date\}/);
 assert.match(page,/\{collectionMode&&<label[^]*?collectionsCopy\.form\.expectedCollection[^]*?value=\{financeForm\.forecast_collection_date\}/);
 assert.doesNotMatch(page,/\{localizedRegister&&<label[^]*?value=\{financeForm\.forecast_collection_date\}/);
 assert.match(page,/collectionsCopy\.columns\.expectedCollection/);
 assert.match(page,/financeCollectionPromiseSummary\(scopedRows\.flatMap/);
 assert.match(page,/setWorkspace\(\{finance_section:'operations',finance_view:'pilotage',finance_alert:alert\}\)/);
 assert.match(page,/collectionAlert==='promise'\?financeCollectionPromiseReason\(selectedReceivable,asOf\):null/);
 assert.match(page,/selectedPromiseReason&&<P6CoverageNotice title=\{collectionsCopy\.alerts\.promiseDecision\}/);
 for(const language of ['FR','EN'] as const){
  const copy=getFinanceCollectionsCopy(language);
  assert.ok(copy.columns.expectedCollection);
  assert.ok(copy.form.expectedCollection);
  assert.ok(copy.alerts.items.promise.title&&copy.alerts.items.promise.recommendation);
  assert.ok(copy.alerts.promiseReasons.missing_date&&copy.alerts.promiseReasons.date_due);
  assert.doesNotMatch(copy.alerts.promiseObserved(0,0,2,2),/[€$]|0[,.]00/);
  assert.match(copy.alerts.promiseSource(1,2),language==='FR'?/Aucune conversion ni somme multidevise/:/No currency conversion or multi-currency sum/);
 }
});

test('the expected collection date is a strict date-only Collections command field',()=>{
 const base={operation:'update',recordId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',projectId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',period:'2026-11',periodStart:'2026-11-01',expectedUpdatedAt:'2026-11-14T08:00:00.000Z'} as const;
 const command=parseFinancePeriodCommand({...base,values:{forecast_collection_date:'2026-11-20'}});
 assert.equal(command.values.forecast_collection_date,'2026-11-20');
 assert.deepEqual(financePeriodRequiredScopes(command.values),['collections']);
 assert.equal(parseFinancePeriodCommand({...base,values:{forecast_collection_date:null}}).values.forecast_collection_date,null);
 for(const invalid of ['2026-02-30','2026-11-20T00:00:00Z',12]){
  assert.throws(()=>parseFinancePeriodCommand({...base,values:{forecast_collection_date:invalid}}),/FINANCE_PERIOD_INVALID_DATE/);
 }
});
