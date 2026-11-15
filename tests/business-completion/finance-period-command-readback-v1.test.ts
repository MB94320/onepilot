import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financePeriodCommandOutcomeUncertain,financePeriodCommandReadback,type FinancePeriodCommand} from '../../src/lib/finance/periodCommand.ts';

const organization='33333333-3333-4333-8333-333333333333';
const project='22222222-2222-4222-8222-222222222222';
const record='11111111-1111-4111-8111-111111111111';
const updatedAt='2026-11-14T09:00:00.000Z';
const update:FinancePeriodCommand={operation:'update',recordId:record,projectId:project,period:'2026-11',
 periodStart:'2026-11-15',expectedUpdatedAt:'2026-11-14T08:00:00.000Z',values:{collected_amount:100}};
const receipt={ok:true as const,recordId:record,updatedAt};
const row={id:record,organization_id:organization,project_id:project,period_start:'2026-11-15',updated_at:updatedAt};

test('the refreshed Finance projection confirms the exact tenant, project, record, legacy date and command timestamp',()=>{
 assert.equal(financePeriodCommandReadback(update,receipt,organization,[row]),row);
 const create:FinancePeriodCommand={operation:'create',recordId:null,projectId:project,period:'2026-11',
  periodStart:null,expectedUpdatedAt:null,values:{forecast_to_complete:0,payment_terms_days:30}};
 assert.ok(financePeriodCommandReadback(create,receipt,organization,[{...row,period_start:'2026-11-01'}]));
});

test('stale, foreign, mismatched and incomplete readbacks keep the Finance draft unconfirmed',()=>{
 const cases=[
  [{...row,organization_id:'44444444-4444-4444-8444-444444444444'}],
  [{...row,project_id:'44444444-4444-4444-8444-444444444444'}],
  [{...row,id:'44444444-4444-4444-8444-444444444444'}],
  [{...row,period_start:'2026-11-01'}],
  [{...row,updated_at:'2026-11-14T08:00:00.000Z'}],
  [],
 ] as const;
 for(const rows of cases)assert.equal(financePeriodCommandReadback(update,receipt,organization,rows),null);
 assert.equal(financePeriodCommandReadback(update,{...receipt,recordId:'44444444-4444-4444-8444-444444444444'},organization,[row]),null);
 assert.equal(financePeriodCommandReadback(update,{...receipt,updatedAt:null},organization,[row]),null);
 assert.equal(financePeriodCommandReadback(update,{...receipt,updatedAt:'invalid'},organization,[row]),null);
});

test('confirming a promise date requires its exact persisted date or explicit null',()=>{
 const date='2026-12-10';
 const withDate:FinancePeriodCommand={...update,values:{forecast_collection_date:date}};
 const clearDate:FinancePeriodCommand={...update,values:{forecast_collection_date:null}};
 const dated={...row,forecast_collection_date:date};
 const cleared={...row,forecast_collection_date:null};
 assert.equal(financePeriodCommandReadback(withDate,receipt,organization,[dated]),dated);
 assert.equal(financePeriodCommandReadback(clearDate,receipt,organization,[cleared]),cleared);
 assert.equal(financePeriodCommandReadback(withDate,receipt,organization,[cleared]),null);
 assert.equal(financePeriodCommandReadback(clearDate,receipt,organization,[row]),null);
 assert.equal(financePeriodCommandReadback(withDate,receipt,organization,[{...dated,forecast_collection_date:'2026-12-09'}]),null);
 assert.equal(financePeriodCommandReadback(withDate,receipt,organization,[dated,cleared]),null);
});

test('an uncertain save is verified by re-reading only and cannot submit a second create implicitly',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const save=page.slice(page.indexOf('async function saveFinance'),page.indexOf('async function verifyFinanceConfirmation'));
 const verify=page.slice(page.indexOf('async function verifyFinanceConfirmation'),page.indexOf('const expenseValidation'));
 assert.match(save,/setPendingFinanceConfirmation\(pending\)[\s\S]*query\.refetch\(\)/);
 assert.match(verify,/query\.refetch\(\)[\s\S]*financePeriodCommandReadback\(pendingFinanceConfirmation\.command,pendingFinanceConfirmation\.receipt/);
 assert.doesNotMatch(verify,/requestFinancePeriodCommand|(?:^|[^\w])fetch\(|\.insert\(|\.update\(/);
 assert.match(page,/if \(saving \|\| pendingFinanceConfirmation \|\| !financeForm/);
 assert.match(page,/readOnly=\{Boolean\(pendingFinanceConfirmation\)\}/);
 assert.match(page,/Relire sans renvoyer/);
});

test('transport and malformed-success failures become ambiguous without claiming a saved revision',()=>{
 for(const result of [
  {ok:false as const,status:408,error:'REQUEST_TIMEOUT'},
  {ok:false as const,status:500,error:'SERVER_ERROR'},
  {ok:false as const,status:503,error:'FINANCE_PERIOD_COMMAND_UNAVAILABLE'},
 ])assert.equal(financePeriodCommandOutcomeUncertain(result),true);
 for(const result of [
  {ok:false as const,status:400,error:'FINANCE_PERIOD_INVALID_REQUEST'},
  {ok:false as const,status:403,error:'FINANCE_WRITE_DENIED'},
  {ok:false as const,status:409,error:'FINANCE_PERIOD_CONFLICT'},
 ])assert.equal(financePeriodCommandOutcomeUncertain(result),false);

 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const save=page.slice(page.indexOf('async function saveFinance'),page.indexOf('async function verifyFinanceConfirmation'));
 const close=page.slice(page.indexOf('async function closePendingFinanceDraft'),page.indexOf('const expenseValidation'));
 assert.match(save,/financePeriodCommandOutcomeUncertain\(result\)[\s\S]*setPendingFinanceConfirmation\(\{kind:'ambiguous',command\}\)/);
 assert.match(page,/Aucun succès n’est annoncé et la commande ne peut pas être renvoyée/);
 assert.match(close,/pendingFinanceDiscard\.canDiscard\(\)[\s\S]*setPendingFinanceConfirmation\(null\)[\s\S]*query\.refetch\(\)/);
 assert.doesNotMatch(close,/requestFinancePeriodCommand|(?:^|[^\w])fetch\(|\.insert\(|\.update\(/);
});
