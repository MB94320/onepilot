import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {accountAccessDefaults,accountAccessFilters,accountAccessSelection,getAccountAccessCopy} from '../../src/components/profile/accountAccessCopy.ts';
import {accountCatalogQueryDefaults} from '../../src/components/profile/accountCatalogCopy.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const grant='11111111-aaaa-4111-8111-111111111111';
const membership='membership-22222222-bbbb-4222-8222-222222222222';
const granted=[{id:grant,status:'active'},{id:membership,status:'pending'}];
const params=(value:string)=>new URLSearchParams({'account.access':value});

test('a deep access URL resolves only the unique record in the current account read',()=>{
  assert.equal(accountAccessSelection(params(grant.toUpperCase()),granted,true).row,granted[0]);
  assert.equal(accountAccessSelection(params(membership),granted,true).row,granted[1]);
  assert.equal(accountAccessSelection(params(grant),[granted[1]],true).row,null);
  assert.equal(accountAccessSelection(params(grant),granted,false).row,null);
  assert.equal(accountAccessSelection(params(grant),[granted[0],granted[0]],true).row,null);
  const duplicated=params(grant);
  duplicated.append('account.access',membership);
  assert.deepEqual(accountAccessSelection(duplicated,granted,true),{requested:true,valid:false,row:null});
  assert.deepEqual(accountAccessSelection(params('../elsewhere'),granted,true),{requested:true,valid:false,row:null});
  const refreshed=[{id:grant,status:'suspended'}];
  assert.equal(accountAccessSelection(params(grant),refreshed,true).row,refreshed[0]);
});

test('opening, F5 and returning preserve the account panel and non-sensitive filter keys',()=>{
  const defaults={...accountCatalogQueryDefaults,...accountAccessDefaults};
  const initial=new URLSearchParams({'account.view':'access','account.access.type':'internal','account.access.status':'active','account.access.expiration':'soon'});
  const opened=new URLSearchParams(mergeWorkspaceQuery(initial,defaults,{'account.access':grant}));
  const afterReload=readWorkspaceQuery(new URLSearchParams(opened.toString()),defaults);
  assert.equal(afterReload['account.access'],grant);
  assert.equal(afterReload['account.access.status'],'active');
  const closed=new URLSearchParams(mergeWorkspaceQuery(opened,defaults,{'account.access':''}));
  assert.equal(closed.toString(),initial.toString());
  const reset=new URLSearchParams(mergeWorkspaceQuery(opened,defaults,accountAccessFilters));
  assert.equal(reset.get('account.access'),grant);
  assert.equal(reset.get('account.view'),'access');
  assert.equal(reset.has('account.access.type'),false);
});

test('the live account route binds read results to its user and keeps localized inspection actions',()=>{
  const route=readFileSync('src/app/[orgId]/(protected)/account/page.tsx','utf8');
  const page=readFileSync('src/components/profile/AccountSubscriptionPage.tsx','utf8');
  assert.match(route,/<AccountSubscriptionPage params=\{params\}/);
  assert.match(page,/queryKey: \["account-access-golden", orgId, rawUser\?\.id\]/);
  assert.match(page,/const userId = rawUser!\.id, organizationId = organization\.data\.id/);
  assert.match(page,/platform_access_grants[^\n]+\.eq\("organization_id", organizationId\)\.eq\("user_id", userId\)\.order\("id"\)\.range\(from, to\)/);
  assert.match(page,/accessReadReady=Boolean\(rawUser\?\.id\)&&query\.isSuccess&&!query\.isFetching&&!query\.isPlaceholderData/);
  assert.match(page,/selected=subscriptionPanel==='access'\?accessSelection\.row:null/);
  assert.match(page,/value=\{accountWorkspace\[key\]\} onChange=\{event=>updateAccountWorkspace\(\{\[key\]:event\.target\.value\}\)\}/);
  assert.match(page,/onView=\{\(\)=>setSelected\(row\)\}/);
  assert.match(page,/canManageAccess\?<div className="flex flex-wrap gap-2">/);
  assert.match(page,/await query\.refetch\(\)/);
  assert.match(page,/formatP6Date\(value,\{locale:catalogLocale/);
  assert.equal(getAccountAccessCopy('FR').back,'Retour aux accès du compte');
  assert.equal(getAccountAccessCopy('EN').back,'Back to account access');
  assert.equal(getAccountAccessCopy('EN').statuses.active,'Active');
  assert.equal(getAccountAccessCopy('FR').statuses.active,'Actif');
  assert.deepEqual(Object.keys(getAccountAccessCopy('FR').columns),Object.keys(getAccountAccessCopy('EN').columns));
});
