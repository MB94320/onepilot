import assert from 'node:assert/strict';import test from 'node:test';
import {readFileSync} from 'node:fs';
import {accountAccessExpiration,accountAccessUsage,accountExportGranted} from '../../src/lib/subscription/accessUsage.ts';
import {readAccountGrantRegister} from '../../src/lib/subscription/accountGrantRegister.ts';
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
 assert.match(page,/readAccountGrantRegister\(\(from, to\) =>[\s\S]+?count:"exact"\}\).eq\("organization_id", organizationId\).eq\("user_id", userId\).order\("id"\).range\(from, to\)/);
 assert.match(page,/accessArtifactsReady=Boolean\(accessReadReady&&organizationMatchesRoute&&query\.data\?\.grantsComplete\)/);
 assert.match(page,/if\(result\.error\|\|!result\.data\?\.grantsComplete\|\|result\.data\.organization\.id!==organization\?\.id/);
 assert.ok(page.includes('accessReadReady&&query.data?.grantsComplete?accountAccessUsage'));
 assert.match(page,/\(!expirationFilter\s*\|\|\s*expiration\(row\)\s*===\s*expirationFilter\)/);
 assert.ok(page.includes("'account.access.expiration':'soon','account.access.origin':'analytics'"));
 assert.ok(page.includes("onClick={()=>setSubscriptionPanel('analytics')}"));
 assert.ok(page.includes('onClick={openExpiringAccess} disabled={!accessUsage}'));
});

test('personal grant pagination validates the whole tenant and actor scope before making it usable',async()=>{
 const grants=Array.from({length:501},(_,index)=>({
  id:String(index),organization_id:'tenant-a',user_id:'user-a',
 }));
 const requests:number[][]=[];
 const complete=await readAccountGrantRegister(async(from,to)=>{
  requests.push([from,to]);
  return {data:grants.slice(from,to+1),count:grants.length,error:null};
 },'tenant-a','user-a');
 assert.equal(complete.grantsComplete,true);
 assert.deepEqual(complete.grants,grants);
 assert.deepEqual(requests,[[0,499],[500,500]]);
});

test('missing pages, count drift and unexpected actors or tenants produce an unavailable register',async()=>{
 const own={id:'g1',organization_id:'tenant-a',user_id:'user-a'};
 for(const rows of [[{...own,organization_id:'other'}],[{...own,user_id:'other'}],[own,own]]){
  const actual=await readAccountGrantRegister(async()=>({data:rows,count:rows.length,error:null}),'tenant-a','user-a');
  assert.deepEqual(actual,{grants:[],grantsComplete:false});
 }
 const drift=await readAccountGrantRegister(async(from)=>({
  data:from===0?Array.from({length:500},(_,index)=>({...own,id:String(index)})):null,
  count:from===0?501:502,error:null,
 }),'tenant-a','user-a');
 assert.deepEqual(drift,{grants:[],grantsComplete:false});
 const zero=await readAccountGrantRegister(async()=>({data:[],count:0,error:null}),'tenant-a','user-a');
 assert.deepEqual(zero,{grants:[],grantsComplete:true});
});
