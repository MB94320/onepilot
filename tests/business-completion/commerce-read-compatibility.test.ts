import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCompatibleCommerceCockpit,commerceCockpitColumns,legacyCommerceCockpitColumns,commerceForecastColumns} from '../../src/lib/business/commerceReadCompatibility.ts';
import {commercialOutcome} from '../../src/lib/business/commerceMetrics.ts';
test('modern read preserves explicit governed outcome and exact count',async()=>{
 const row={id:'a',stage:'negotiation',commercial_outcome:'abandoned'};const columns:string[]=[];
 const r=await readCompatibleCommerceCockpit(async c=>{columns.push(c);return {data:[row],error:null,count:1};});
 assert.deepEqual(columns,[commerceCockpitColumns]);assert.equal(r.data?.[0],row);assert.equal(r.count,1);assert.equal(commercialOutcome(r.data![0]),'abandoned');
});
test('only the absent optional outcome column enables the bounded read, with exact count intact',async()=>{
 const columns:string[]=[];const row={id:'a',stage:'Gagné'};
 const r=await readCompatibleCommerceCockpit(async c=>{columns.push(c);return columns.length===1?{data:null,count:null,error:{code:'42703',message:'column commercial_opportunities.commercial_outcome does not exist'}}:{data:[row],error:null,count:501};});
 assert.deepEqual(columns,[commerceCockpitColumns,legacyCommerceCockpitColumns]);assert.equal(r.count,501);assert.equal(r.data?.[0],row);assert.equal('commercial_outcome' in row,false);assert.equal(commercialOutcome(row),'won');assert.doesNotMatch(columns[1],/\*/);
});
test('unknown legacy decision stays unknown',()=>assert.equal(commercialOutcome({stage:'qualification'}),null));
test('permission, network and required column errors do not trigger retry or become zero',async()=>{
 for(const error of [{code:'42501',message:'commercial_outcome denied'},{code:'42703',message:'column organization_id does not exist'},{message:'network unavailable'}]){
  let calls=0;const r=await readCompatibleCommerceCockpit(async()=>{calls++;return {data:null,error,count:null};});assert.equal(calls,1);assert.equal(r.error,error);assert.equal(r.count,null);
 }
});
test('a legacy read failure remains an error, never an empty successful cockpit',async()=>{
 let calls=0;const denied={code:'42501',message:'denied'};
 const r=await readCompatibleCommerceCockpit(async()=>++calls===1?{data:null,count:null,error:{code:'PGRST204',message:'commercial_outcome column absent from schema cache'}}:{data:null,count:null,error:denied});assert.equal(calls,2);assert.equal(r.error,denied);assert.equal(r.data,null);
});

test('forecast keeps its own code projection and never broadens fields on retry',async()=>{
 const columns:string[]=[];
 const r=await readCompatibleCommerceCockpit(async c=>{columns.push(c);return columns.length===1?{data:null,count:null,error:{code:'42703',message:'column commercial_opportunities.commercial_outcome does not exist'}}:{data:[{id:'a',code:'OPP-001'}],count:1,error:null};},commerceForecastColumns);
 assert.deepEqual(columns,[commerceForecastColumns,commerceForecastColumns.replace(',commercial_outcome','')]);assert.match(columns[1],/\bcode\b/);assert.doesNotMatch(columns[1],/estimated_cost|\*/);assert.equal(r.count,1);
});
