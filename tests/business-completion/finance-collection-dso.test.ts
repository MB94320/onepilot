import assert from 'node:assert/strict';
import test from 'node:test';
import {readFinanceCollectionDso} from '../../src/lib/finance/collectionDso.ts';

const tenant='tenant';
const targeted=['invoice','paid-zero'];
const invoice={
  id:'invoice',coverage:'complete',currency:'EUR',invoiceDate:'2026-09-01',
  facts:[{receiptDate:'2026-10-01',amount:60},{receiptDate:'2026-10-11',amount:40}],
};
const empty={id:'paid-zero',coverage:'empty',facts:[]};

test('DSO weights each real partial receipt and describes the requested coverage',()=>{
  assert.deepEqual(readFinanceCollectionDso(tenant,targeted,[
    {organizationId:tenant,periods:[invoice]},
    {organizationId:tenant,periods:[empty]},
  ]),{days:34,coveredPeriods:2,totalPeriods:2,observedReceipts:2,reason:'available'});
});

test('a legacy unreconciled balance, an empty cohort, and mixed currencies never become zero days',()=>{
  const second=(period:unknown)=>[{organizationId:tenant,periods:[invoice,period]}];
  assert.equal(readFinanceCollectionDso(tenant,targeted,second({...empty,coverage:'incomplete'})).reason,'incomplete');
  assert.deepEqual(readFinanceCollectionDso(tenant,[empty.id],[{organizationId:tenant,periods:[empty]}]),
    {days:null,coveredPeriods:1,totalPeriods:1,observedReceipts:0,reason:'empty'});
  assert.equal(readFinanceCollectionDso(tenant,targeted,second({...invoice,id:empty.id,currency:'USD'})).days,null);
});

test('missing, repeated, foreign, or invalid results cannot supply a DSO',()=>{
  for(const payload of [
    {organizationId:'foreign',periods:[invoice,empty]},
    {organizationId:tenant,periods:[invoice]},
    {organizationId:tenant,periods:[invoice,invoice]},
    {organizationId:tenant,periods:[invoice,{...empty,id:'neighbor'}]},
    {organizationId:tenant,periods:[{...invoice,facts:[{receiptDate:'2026-08-01',amount:100}]},empty]},
  ]) assert.throws(()=>readFinanceCollectionDso(tenant,targeted,[payload]));
});
