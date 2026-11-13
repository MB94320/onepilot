import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePersonalProfile,profileStatus} from '../../src/lib/profile/profileContract.ts';
import {validAuditReason} from '../../src/lib/p6-ui/reason.ts';
test('audit reasons accept explicit short reasons, reject whitespace and bounded payload overflow',()=>{
 for(const value of ['Besoin projet','Correction rôle','Erreur attribution','Changement fonction'])assert.equal(validAuditReason(value),true);
 for(const value of ['', ' \n\t ', null, {}, 'x'.repeat(2001)])assert.equal(validAuditReason(value),false);
});
test('personal profile normalizes descriptive fields and requires display name',()=>{
 assert.deepEqual(parsePersonalProfile({firstName:' Léa ',lastName:' Martin ',displayName:' Léa Martin ',phone:''}),{firstName:'Léa',lastName:'Martin',displayName:'Léa Martin',phone:''});
 assert.throws(()=>parsePersonalProfile({firstName:'',lastName:'',displayName:'  ',phone:''}));
});
test('cross-user and authority substitution is denied before mutation',()=>{
 const valid={firstName:'Léa',lastName:'Martin',displayName:'Léa Martin',phone:''};
 for(const key of ['user_id','userId','id','role','app_metadata','organization_id'])assert.throws(()=>parsePersonalProfile({...valid,[key]:'foreign'}),/SELF_SCOPE_DENIED/);
});
test('Founder remains active without fabricated membership and tenant status is not inferred from missing membership',()=>{
 assert.equal(profileStatus(true,[]),'active');
 assert.equal(profileStatus(false,[{status:'active'}]),'active');
 assert.equal(profileStatus(false,[{status:'suspended',suspended_at:'2026-10-01'}]),'suspended');
 assert.equal(profileStatus(false,[{status:'revoked'}]),'revoked');
 assert.equal(profileStatus(false,[{status:'active',ends_at:'2020-01-01'}]),'pending');
});
