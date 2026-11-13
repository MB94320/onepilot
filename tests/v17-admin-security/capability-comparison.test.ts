import assert from 'node:assert/strict';
import test from 'node:test';
import {comparePublicCapabilities,publicCapabilityCell,type PublicCapability} from '../../src/lib/subscription/capabilityComparison.ts';
import {featureCell} from '../../src/lib/subscription/commercial.ts';
const feature:PublicCapability={feature_key:'reporting.advanced',category:'Reporting',fr_label:'Rapports avancés',description:'Rapports',entitlement_key:'feature.advanced_reporting',availability:'AVAILABLE',display_order:10,scope_note:'Selon droits',allocation_recorded:true,enabled:true,commercial_included:false,allocation_availability:null,execution_enabled:null};
test('canonical enabled allocation supplies advanced reports without reading benefit text',()=>assert.deepEqual(publicCapabilityCell(feature),{label:'Inclus',state:'included',executable:true}));
test('planned AI is allocated commercially, never presented as operational',()=>{
 const ai={...feature,availability:'PLANNED' as const,enabled:false,commercial_included:true};
 assert.deepEqual(publicCapabilityCell(ai),{label:'Prévu · non disponible',state:'planned',executable:false});
});
test('allocation-specific planned status blocks an otherwise available feature',()=>{
 const f={...feature,allocation_availability:'PLANNED'};
 assert.equal(publicCapabilityCell(f).state,'planned');
 assert.equal(featureCell({entitlements:[{key:f.entitlement_key,enabled:true,quota:{availability:'PLANNED'}}]},f).executable,false);
});
test('contractual service differs from operational inclusion and unallocated absence',()=>{
 assert.equal(publicCapabilityCell({...feature,availability:'CONTRACT'}).state,'contract');
 assert.equal(publicCapabilityCell({...feature,enabled:false}).state,'excluded');
});
test('canonical absence denies allocation and disabled execution never becomes an included check mark',()=>{
 assert.equal(publicCapabilityCell({...feature,allocation_recorded:false}).state,'excluded');
 assert.equal(publicCapabilityCell({...feature,execution_enabled:false}).state,'unknown');
});
test('missing source does not generate a matrix of false exclusions',()=>assert.deepEqual(comparePublicCapabilities([{plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro'}]),{rows:[],issues:['CAPABILITY_SOURCE_UNAVAILABLE']}));
test('Enterprise hierarchy anomaly is reported without changing an allocation',()=>{
 const result=comparePublicCapabilities([{plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro',capabilities:[feature]},{plan_id:'e',plan_version_id:'v3',code:'enterprise',name:'Enterprise',capabilities:[{...feature,enabled:false}]}]);
 assert.deepEqual(result.issues,['ENTERPRISE_CAPABILITY_GAP']);assert.equal(result.rows[0].cells.e.state,'excluded');
});
test('duplicate or conflicting definitions fail closed rather than merging unrelated capabilities',()=>{
 const pro={plan_id:'p',plan_version_id:'v5',code:'pro',name:'Pro',capabilities:[feature,feature]};
 assert.deepEqual(comparePublicCapabilities([pro]).issues,['DUPLICATE_CAPABILITY']);
 assert.equal(comparePublicCapabilities([{...pro,capabilities:[feature]},{...pro,plan_id:'e',capabilities:[{...feature,availability:'PLANNED'}]}]).rows.length,0);
});
test('four unique offer versions share definitions while retaining their own allocations',()=>{
 const offers=['solo','pro','business-360','enterprise'].map((code,i)=>({plan_id:code,plan_version_id:'version-'+i,code,name:code,capabilities:[{...feature,enabled:i>0}]}));
 const result=comparePublicCapabilities(offers);assert.deepEqual(result.issues,[]);assert.equal(Object.keys(result.rows[0].cells).length,4);assert.equal(result.rows[0].cells.solo.state,'excluded');assert.equal(result.rows[0].cells.enterprise.state,'included');
});
