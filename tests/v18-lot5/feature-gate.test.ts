import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveAdvancedQuality} from '../../src/lib/subscription/featureGate.ts';
test('advanced quality uses server feature decision without UI fallback on denial',async()=>{
 assert.equal(await resolveAdvancedQuality({check:async()=>({data:false,error:null}),legacyVersion:async()=>2}),false);
 assert.equal(await resolveAdvancedQuality({check:async()=>({data:true,error:null}),legacyVersion:async()=>3}),true);
});
test('prepared compatibility is pinned legacy ONLY; live errors and new versions fail closed',async()=>{
 assert.equal(await resolveAdvancedQuality({check:async()=>({data:null,error:{code:'PGRST202'}}),legacyVersion:async()=>2}),true);
 for(const [code,version] of [['PGRST202',3],['42501',2],['PGRST202',null]] as const){
  await assert.rejects(resolveAdvancedQuality({check:async()=>({data:null,error:{code}}),legacyVersion:async()=>version}));
 }
});
