import {test} from 'node:test';
import assert from 'node:assert/strict';
import {thirdPartyStatus,thirdPartyIsActive} from '../../src/lib/business/thirdPartyPresentation.ts';
test('organisation statuses use codes, not a neutral fallback for translated labels',()=>{
 for(const [status,label,tone] of [['active','Actif','success'],['suspended','Suspendu','warning'],['inactive','Inactif','neutral'],['archived','Archivé','neutral']])assert.deepEqual(thirdPartyStatus({status,reviewRequired:false}),status==='active'?{label,tone,badgeColor:'active'}:{label,tone});
 assert.deepEqual(thirdPartyStatus({status:'ACTIVE',reviewRequired:false}),{label:'Actif',tone:'success',badgeColor:'active'});
 assert.deepEqual(thirdPartyStatus({status:'unknown',reviewRequired:false}),{label:'À qualifier',tone:'neutral'});
 assert.deepEqual(thirdPartyStatus({status:'active',reviewRequired:true}),{label:'À vérifier',tone:'warning'});
});
test('suspended, pending and unmapped organisations never count as active',()=>{
 for(const status of ['suspended','pending','unknown','inactive','archived'])assert.equal(thirdPartyIsActive({status,reviewRequired:false}),false);
 assert.equal(thirdPartyIsActive({status:'ACTIVE',reviewRequired:false}),true);
 assert.equal(thirdPartyIsActive({status:'active',reviewRequired:true}),false);
});
