import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readAuthorizedCommerceReporting} from '../../src/lib/business/commerceReportingRead.ts';
const allowed={tenants:[{id:'tenant-a',slug:'qa-a'}],allowedModules:['commerce','pilotage']};
test('no source retrieval without normal session, tenant scope and Commerce READ',async()=>{
 for(const context of [null,{...allowed,allowedModules:['pilotage']},{...allowed,tenants:[{id:'tenant-b',slug:'qa-b'}]}]){
  let reads=0;await assert.rejects(()=>readAuthorizedCommerceReporting('qa-a',{context:async()=>context,read:async()=>{reads++;return {data:[],error:null,count:0};}}));assert.equal(reads,0);
 }
});
test('canonical resolved tenant, archive rule, order, bound and exact count survive legacy retry',async()=>{
 const calls:Parameters<Parameters<typeof readAuthorizedCommerceReporting>[1]['read']>[0][]=[];
 const r=await readAuthorizedCommerceReporting('qa-a',{context:async()=>allowed,read:async input=>{calls.push(input);return calls.length===1?{data:null,count:null,error:{code:'42703',message:'column commercial_outcome does not exist'}}:{data:[],count:501,error:null};}});
 assert.equal(calls.length,2);for(const call of calls){assert.equal(call.organizationId,'tenant-a');assert.equal(call.limit,500);assert.equal(call.excludeStatus,'ARCHIVED');assert.equal(call.order,'created_at');assert.doesNotMatch(call.columns,/salary|user_id|\*/);}assert.equal(r.truncated,true);assert.equal(r.count,501);
});
test('revoked READ is checked again, not reused from a previous successful request',async()=>{
 let permitted=true,reads=0;
 const deps={context:async()=>permitted?allowed:{...allowed,allowedModules:['pilotage']},read:async()=>{reads++;return {data:[],count:0,error:null};}};
 await readAuthorizedCommerceReporting('qa-a',deps);permitted=false;await assert.rejects(()=>readAuthorizedCommerceReporting('qa-a',deps),/COMMERCE_READ_DENIED/);assert.equal(reads,1);
});
test('a source denial or missing count does not become a successful zero',async()=>{
 for(const result of [{data:null,count:null,error:{code:'42501',message:'denied'}},{data:[],count:null,error:null}])await assert.rejects(()=>readAuthorizedCommerceReporting('qa-a',{context:async()=>allowed,read:async()=>result}),/COMMERCE_SOURCE_UNAVAILABLE/);
});


test('short results below the requested limit remain partial and impossible counts are refused',async()=>{
 const deps={context:async()=>allowed,read:async()=>({data:[],count:0,error:null})};
 assert.equal((await readAuthorizedCommerceReporting('qa-a',deps)).truncated,false);
 const one={id:'opportunity',title:'QA',stage:'qualification',status:'ACTIVE',third_party_id:null,estimated_revenue:null,probability_percent:null,target_date:null,created_at:'2026-11-01'};
 assert.equal((await readAuthorizedCommerceReporting('qa-a',{...deps,read:async()=>({data:[one],count:2,error:null})})).truncated,true);
 await assert.rejects(()=>readAuthorizedCommerceReporting('qa-a',{...deps,read:async()=>({data:[one],count:0,error:null})}),/COMMERCE_SOURCE_UNAVAILABLE/);
});
