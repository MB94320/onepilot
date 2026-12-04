import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchOrderConsultation,readOrderConsultation} from '../../src/lib/business/orderConsultation.ts';

const tenant='d3600000-0000-4000-8002-000000000000';
const otherTenant='d3600000-0000-4000-8003-000000000000';
const order='70000000-0000-4000-8000-000000000101';
const otherOrder='70000000-0000-4000-8000-000000000102';
const line={id:'line-1',lot:'A',designation:'Committed line',quantity:'2.5',unitPrice:'100.25',
 dueDate:'2026-12-10',status:'ACTIVE'};
const payload={organizationId:tenant,orderId:order,
 publication:{version:2,publishedAt:'2026-12-03T10:00:00+00:00',currency:'EUR'},lines:[line]};

test('only accepts the exact published order projection',()=>{
 assert.deepEqual(readOrderConsultation(payload,tenant,order),payload);
 assert.equal(readOrderConsultation(payload,otherTenant,order),null);
 assert.equal(readOrderConsultation(payload,tenant,otherOrder),null);
 for(const unexpected of [
  {...payload,title:'Mutable title'},
  {...payload,publication:null},
  {...payload,publication:{...payload.publication,costMinor:1}},
  {...payload,lines:[{...line,quoteLineId:'private'}]},
  {...payload,lines:[{...line,quantity:'0'}]},
  {...payload,lines:[{...line,dueDate:'2026-02-31'}]},
  {...payload,lines:[line,line]},
 ])assert.equal(readOrderConsultation(unexpected,tenant,order),null);
});

test('requests only the consultation overload and fails closed on denial, missing RPC or mismatched payload',async()=>{
 const called:unknown[]=[];
 const result=await fetchOrderConsultation(async args=>{
  called.push(args);
  return {data:payload,error:null};
 },tenant,order);
 assert.deepEqual(called,[{p_tenant:tenant,p_order:order,p_offset:0,p_projection:'consultation'}]);
 assert.deepEqual(result,{status:200,data:payload});
 for(const [code,status] of [['42501',403],['PGRST202',503]] as const){
  assert.deepEqual(await fetchOrderConsultation(async()=>({data:null,error:{code}}),tenant,order),{status,data:null});
 }
 assert.deepEqual(await fetchOrderConsultation(async()=>({data:payload,error:null}),tenant,otherOrder),{status:503,data:null});
 assert.deepEqual(await fetchOrderConsultation(async()=>{throw new Error('offline');},tenant,order),{status:503,data:null});
});
