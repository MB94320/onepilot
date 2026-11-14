import assert from 'node:assert/strict';import test from 'node:test';
import {readFileSync} from 'node:fs';
import {accountAccessExpiration,accountAccessUsage,accountExportGranted} from '../../src/lib/subscription/accessUsage.ts';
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

test('the upcoming queue matches the measured assignments and applies the same inclusive thirty-day limit',()=>{
 const base={status:'active',startsAt:null,endsAt:'2026-12-03T12:00:00Z'};
 const rows=[base,{...base,startsAt:'2026-11-05'},{...base,effect:'deny'},{...base,suspendedAt:'2026-11-01'},
  {...base,endsAt:'2026-11-03T12:00:00Z'},{...base,endsAt:'invalid'},{...base,endsAt:'2026-12-03T12:00:01Z'}];
 assert.deepEqual(rows.map(row=>accountAccessExpiration(row,now)),['soon','future','future','future','expired','unknown','future']);
 assert.deepEqual(accountAccessUsage(rows,now),{active:2,expiring:1});
 assert.equal(accountAccessExpiration(base,NaN),'unknown');
});
test('the mounted account analytics uses the register scope and disables counts and drill-down when truncated',()=>{
 const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
 assert.ok(page.includes('grants.count===grants.data?.length'));
 assert.ok(page.includes('accessReadReady&&query.data?.grantsComplete?accountAccessUsage'));
 assert.ok(page.includes("(!expirationFilter || expiration(row) === expirationFilter)"));
 assert.ok(page.includes("'account.access.expiration':'soon','account.access.origin':'analytics'"));
 assert.ok(page.includes("onClick={()=>setSubscriptionPanel('analytics')}"));
 assert.ok(page.includes('onClick={openExpiringAccess} disabled={!accessUsage}'));
});
