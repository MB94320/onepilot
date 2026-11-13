import {test} from 'node:test';import assert from 'node:assert/strict';import {resourcePagedCollection} from '../../src/lib/hr/resourcePagedCollection.ts';
test('1,301 matching rows are complete despite a 500-row transport page, with bounded concurrency',async()=>{
 const rows=Array.from({length:1301},(_,id)=>({id:String(id)}));let active=0,maximum=0,calls=0;
 const result=await resourcePagedCollection(async(from,to)=>{active++;maximum=Math.max(maximum,active);calls++;await Promise.resolve();active--;return {data:rows.slice(from,to+1),count:rows.length,error:null};},r=>r.id);
 assert.equal(result.length,1301);assert.equal(calls,3);assert.ok(maximum<=4);assert.equal(result.at(-1)?.id,'1300');
});
test('server truncation, missing counts, permission failure and count drift never produce partial KPIs',async()=>{
 const first=Array.from({length:500},(_,id)=>({id:String(id)}));
 for(const read of [async()=>({data:first,count:null,error:null}),async()=>({data:null,count:null,error:'denied'}),async(from:number)=>({data:from===0?first:[],count:600,error:null}),async(from:number)=>({data:first,count:from===0?600:601,error:null})])await assert.rejects(resourcePagedCollection(read,r=>r.id));
});
test('duplicate composite identities across pages fail closed; genuine empty source remains empty',async()=>{
 await assert.rejects(resourcePagedCollection(async()=>({data:[{id:'same'}],count:2,error:null}),r=>r.id,1,10));
 assert.deepEqual(await resourcePagedCollection(async()=>({data:[],count:0,error:null}),r=>String(r)),[]);
});

test('failed first and subsequent pages retain the original cause while totals still fail closed',async()=>{
 const sourceError={code:'42501',message:'private source detail'};
 for(const offset of [0,1]){
  await assert.rejects(resourcePagedCollection(async(from)=>from===offset?{data:null,count:null,error:sourceError}:{data:[{id:'first'}],count:2,error:null},r=>r.id,1,10),error=>{
   assert.ok(error instanceof Error);assert.equal(error.cause,sourceError);assert.doesNotMatch(error.message,/private source detail/);return true;
  });
 }
});
