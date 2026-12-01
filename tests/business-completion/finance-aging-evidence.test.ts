import {test} from 'node:test';
import assert from 'node:assert/strict';
import {financeReceivableAgeDetail,summarizeFinanceReceivableAge} from '../../src/lib/business/financePeriods.ts';

const today='2026-11-30';

test('ageing distinguishes a recorded due date and balance from a derived balance',()=>{
 assert.deepEqual(financeReceivableAgeDetail({invoice_due_date:today,outstanding_amount:100},today),{
  band:'current',overdueDays:0,balanceSource:'recorded',
 });
 assert.deepEqual(financeReceivableAgeDetail({invoice_due_date:'2026-12-01',outstanding_amount:100},today),{
  band:'current',overdueDays:0,balanceSource:'recorded',
 });
 assert.deepEqual(financeReceivableAgeDetail({invoice_due_date:'2026-10-30',invoiced_amount:250,collected_amount:150},today),{
  band:'31-60',overdueDays:31,balanceSource:'derived',
 });
 assert.deepEqual(financeReceivableAgeDetail({outstanding_amount:100},today),{
  band:'undated',overdueDays:null,balanceSource:'recorded',
 });
});

test('an unverified collection closure retains the collectible balance and its provenance',()=>{
 const invoice={invoice_due_date:'2026-10-30',invoice_reference:'INV-01',invoiced_amount:250,collected_amount:150,collection_status:'collected'};
 assert.deepEqual(financeReceivableAgeDetail(invoice,today),{
  band:'31-60',overdueDays:31,balanceSource:'unattested_closure',
 });
 assert.deepEqual(financeReceivableAgeDetail({...invoice,collected_amount:250},today),{
  band:null,overdueDays:null,balanceSource:'attested_closure',
 });
});

test('missing and invalid balances remain unavailable in ageing totals',()=>{
 const entries=[{invoice_due_date:today,outstanding_amount:-1},{invoice_due_date:today}];
 assert.deepEqual(financeReceivableAgeDetail(entries[0],today),{
  band:null,overdueDays:null,balanceSource:'unavailable',
 });
 assert.equal(summarizeFinanceReceivableAge(entries,today).unavailableCount,2);
});
