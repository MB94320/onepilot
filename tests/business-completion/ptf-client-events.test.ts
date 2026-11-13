import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ptfClientAcceptance,validatePtfClientEvent,type PtfClientEvent} from '../../src/lib/business/ptf.ts';
const valid={eventType:'ACCEPTED',eventDate:'2026-10-13',evidenceMode:'QA_FIXTURE',evidenceReference:'QA-NOVA-PTF-V2',isFixture:true,comment:'QA synthétique, aucun accord réel'};
test('client event requires explicit evidence, real date, fixture label, no injected identity',()=>{
 assert.deepEqual(validatePtfClientEvent(valid),valid);
 for(const value of [{...valid,clientId:'injected'},{...valid,eventDate:'2027-02-30'},{...valid,evidenceReference:''},{...valid,isFixture:false},{...valid,comment:'Accord réel'},{...valid,evidenceReference:'REAL-REF'}])assert.throws(()=>validatePtfClientEvent(value));
});
test('internal approval and acceptance of another version do not prove client acceptance',()=>{
 assert.equal(ptfClientAcceptance([],'ptf-v2'),'NOT_RECORDED');
 const event={id:'event-a',ptf_version_id:'ptf-v1',event_type:'ACCEPTED',is_fixture:false,recorded_at:'2026-10-12T20:00:00Z'} as PtfClientEvent;
 assert.equal(ptfClientAcceptance([event],'ptf-v2'),'NOT_RECORDED');
 assert.equal(ptfClientAcceptance([{...event,ptf_version_id:'ptf-v2',is_fixture:true}],'ptf-v2'),'QA_ACCEPTED');
});
test('latest explicit client decision is authoritative without changing source arrays',()=>{
 const events=[{id:'first',ptf_version_id:'v2',event_type:'TRANSMITTED',is_fixture:false,recorded_at:'2026-10-12T20:00:00Z'},{id:'second',ptf_version_id:'v2',event_type:'REJECTED',is_fixture:false,recorded_at:'2026-10-13T20:00:00Z'}] as PtfClientEvent[];
 assert.equal(ptfClientAcceptance(events,'v2'),'REJECTED');assert.equal(events[0].id,'first');
});
