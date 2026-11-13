import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertDemoBankOrganizations,demoSeedReceipt,demoSeedState} from '../../scripts/p6one-demo360-seed-state.mjs';

test('DEMO 360 distingue un banc vierge et un lot déjà commité',()=>{
 const empty=[{expected:2,occupied:0,matched:0},{expected:1,occupied:0,matched:0}];
 assert.equal(demoSeedState(empty,2),'empty');
 assert.equal(demoSeedState(empty.map(({expected})=>({expected,occupied:expected,matched:expected})),2),'committed');
});
test('DEMO 360 bloque une collision, un lot partiel et une lecture incomplète',()=>{
 const a={expected:2,occupied:2,matched:2};
 assert.throws(()=>demoSeedState([a,{expected:1,occupied:0,matched:0}],2),/DEMO_SEED_CONFLICT/);
 assert.throws(()=>demoSeedState([a,{expected:1,occupied:1,matched:0}],2),/DEMO_SEED_CONFLICT/);
 assert.throws(()=>demoSeedState([a,{expected:1,occupied:2,matched:1}],2),/DEMO_SEED_CONFLICT/);
 assert.throws(()=>demoSeedState([a],2),/DEMO_SEED_STATE_INVALID/);
});

test('la recette DEMO accepte le banc synthétique approuvé et refuse les écarts de périmètre',()=>{
 const bank=[{slug:'qa-rh-a',resources:172},{slug:'qa-rh-b',resources:2}];
 assert.doesNotThrow(()=>assertDemoBankOrganizations(bank));
 assert.throws(()=>assertDemoBankOrganizations([{slug:'qa-rh-a',resources:171},bank[1]]),/DEMO_EXISTING_RH_FIXTURES_CHANGED/);
 assert.throws(()=>assertDemoBankOrganizations([...bank,{slug:'nova',resources:1}]),/DEMO_BANK_NOT_SYNTHETIC_ALLOWLIST/);
 assert.throws(()=>assertDemoBankOrganizations([...bank,bank[1]]),/DEMO_BANK_NOT_SYNTHETIC_ALLOWLIST/);
});

test('le reçu DEMO reflète les lignes observées, même après un commit interrompu',()=>{
 assert.equal(demoSeedReceipt({accountCount:2,seed:null,recordedReady:false}).newTenants,0);
 assert.equal(demoSeedReceipt({accountCount:3,seed:'empty',recordedReady:false}).rowsReady,false);
 assert.deepEqual(demoSeedReceipt({accountCount:3,seed:'committed',recordedReady:false}),{
  status:'LOCAL_SYNTHETIC_FIXTURE_READY_NOT_BROWSER_PASS',newAccounts:3,newTenants:2,rowsReady:true,
 });
 assert.throws(()=>demoSeedReceipt({accountCount:3,seed:'empty',recordedReady:true}),/DEMO_SEED_RECEIPT_MISMATCH/);
});
