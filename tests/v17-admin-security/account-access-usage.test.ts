import assert from 'node:assert/strict';import test from 'node:test';
import {accountAccessUsage,accountExportGranted} from '../../src/lib/subscription/accessUsage.ts';
const now=Date.parse('2026-11-03T12:00:00Z');
test('active access excludes future, expired, suspended and invalid date records',()=>{
 const base={status:'active',startsAt:null,endsAt:null};
 assert.deepEqual(accountAccessUsage([base,{...base,startsAt:'2026-12-01'},{...base,endsAt:'2026-10-01'},{...base,status:'suspended'},{...base,startsAt:'invalid'}],now),{active:1,expiring:0});
});
test('near expiry counts only current access ending within thirty days',()=>assert.deepEqual(accountAccessUsage([{status:'active',startsAt:null,endsAt:'2026-11-20'},{status:'active',startsAt:null,endsAt:'2027-01-01'},{status:'active',startsAt:null,endsAt:'2026-01-01'}],now),{active:2,expiring:1}));

test('READ or a grant for another module does not imply structured export',()=>{
 const g={user_id:'u',module_key:'projects',status:'active',effect:'allow',can_export:true,starts_at:'2026-01-01',ends_at:null};
 assert.equal(accountExportGranted([g],'u',now),false);
 assert.equal(accountExportGranted([{...g,module_key:'administration',can_export:false}],'u',now),false);
});
test('export needs its own current explicit allocation; deny and revocation states win',()=>{
 const g={user_id:'u',module_key:'administration',status:'active',effect:'allow',can_export:true,starts_at:'2026-01-01',ends_at:null};
 assert.equal(accountExportGranted([g],'u',now),true);
 for(const patch of [{user_id:'other'},{status:'suspended'},{starts_at:'invalid'},{starts_at:'2027-01-01'},{ends_at:'2026-01-02'},{suspended_at:'2026-01-02'},{effect:null}])assert.equal(accountExportGranted([{...g,...patch}],'u',now),false);
 assert.equal(accountExportGranted([g,{...g,effect:'deny'}],'u',now),false);
});
