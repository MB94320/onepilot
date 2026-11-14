import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeMeasuredDraftPatch,financeMeasuredDraftValue,financePeriodMeasuredFields} from '../../src/lib/finance/financePeriodMeasuredPatch.ts';

test('an absent historical measure stays blank while an explicit zero stays measured',()=>{
 assert.equal(financeMeasuredDraftValue(null),'');
 assert.equal(financeMeasuredDraftValue(undefined),'');
 assert.equal(financeMeasuredDraftValue('  '),'');
 assert.equal(financeMeasuredDraftValue(0),'0');
 assert.equal(financeMeasuredDraftValue('0'),'0');
 assert.equal(financeMeasuredDraftValue('98.25'),'98.25');
});

test('an unrelated period edit omits missing measures instead of manufacturing zeros',()=>{
 const {patch,invalid}=financeMeasuredDraftPatch({
  baseline_budget:'',production_amount:'124000',actual_cost:'',purchase_amount:'0',expense_amount:null,
  forecast_production_amount:'bad input',forecast_cost_amount:undefined,invoiced_amount:'28000',collected_amount:'0',forecast_invoice_amount:'',
 });
 assert.equal(invalid,true);
 assert.deepEqual(patch,{production_amount:124000,purchase_amount:0,invoiced_amount:28000,collected_amount:0});
 assert.equal(Object.hasOwn(patch,'actual_cost'),false);
 assert.deepEqual(financePeriodMeasuredFields,[
  'baseline_budget','production_amount','actual_cost','purchase_amount','expense_amount',
  'forecast_production_amount','forecast_cost_amount','invoiced_amount','collected_amount','forecast_invoice_amount',
 ]);
});

test('the active Finance editor uses the absence-preserving draft and update patch',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const server=readFileSync('src/lib/finance/periodCommandServer.ts','utf8');
 assert.match(page,/const amountDraft=\(value:unknown\)=>financeMeasuredDraftValue\(row\?value:value\?\?0\)/);
 assert.match(page,/actual_cost: amountDraft\(row\?\.actual_cost\)/);
 assert.match(page,/financeMeasuredDraftPatch\(financeForm,original\?\.amounts\)/);
 assert.match(page,/const changedDraft=\(field:keyof PeriodDraft\)=>!original\|\|original\.amounts\[field\]!==financeForm\[field\]/);
 assert.match(page,/changedDraft\('collection_status'\)\?\{collection_status:financeForm\.collection_status\}:\{\}/);
 assert.match(page,/changedDraft\('comment'\)\?\{dispute_reason:financeForm\.comment\|\|null,comment:financeForm\.comment\|\|null\}:\{\}/);
 assert.match(server,/typeof command\.values\.production_amount==='number'\?\{earned_value:command\.values\.production_amount\}:\{\}/);
 assert.doesNotMatch(page,/earned_value:/);
 assert.doesNotMatch(page,/actual_cost: num\(financeForm\.actual_cost\)/);
});


test('period edits do not rewrite untouched amounts and reject implicit erasure',()=>{
 const original={production_amount:'124000',actual_cost:'98000',forecast_cost_amount:''};
 assert.deepEqual(financeMeasuredDraftPatch({...original},original),{patch:{},invalid:false});
 assert.deepEqual(financeMeasuredDraftPatch({...original,actual_cost:'0'},original),{patch:{actual_cost:0},invalid:false});
 assert.deepEqual(financeMeasuredDraftPatch({...original,actual_cost:''},original),{patch:{},invalid:true});
 assert.deepEqual(financeMeasuredDraftPatch({...original,actual_cost:'98000.0'},original),{patch:{},invalid:false});
});
