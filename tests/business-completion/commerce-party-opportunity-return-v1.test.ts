import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {commerceOpportunityAvvHref,commercePartyOpportunityHref,commercePartyOpportunityReturnHref} from '../../src/lib/business/commerceContinuity.ts';
import {getCommerceOpportunityDrawerCopy} from '../../src/components/commerce/commerceOpportunityDrawerCopy.ts';

const tenant='nexa-conseil';
const party='11111111-1111-4111-8111-111111111111';
const opportunity='22222222-2222-4222-8222-222222222222';
const other='33333333-3333-4333-8333-333333333333';
const base='http://localhost:3000';

test('the linked opportunity and AVV return to the exact party with its directory scope',()=>{
 const scope=new URLSearchParams({
  'table.organizations.search':'Alba & fils','table.organizations.view':'cards',
  'table.organizations.filters':'{"status":{"values":["active"]}}','table.organizations.sort':'name','table.organizations.direction':'desc',
  'table.party-opportunities.search':'2026-04','table.party-opportunities.sort':'code','table.party-opportunities.direction':'asc',
  'returnTo':'https://example.invalid','partyId':other,'entityView':'contacts',
 });
 const href=commercePartyOpportunityHref(tenant,party,opportunity,scope,'client');
 assert.ok(href);
 const detail=new URL(href,base);
 assert.equal(detail.pathname,'/nexa-conseil/commerce/workflow');
 assert.equal(detail.searchParams.get('opportunityId'),opportunity);
 const avv=commerceOpportunityAvvHref(tenant,opportunity,detail.searchParams);
 assert.ok(avv);
 for(const origin of [detail.searchParams,new URL(avv,base).searchParams]){
  const target=commercePartyOpportunityReturnHref(tenant,opportunity,party,origin);
  assert.ok(target);
  const returned=new URL(target,base);
  assert.equal(returned.pathname,'/nexa-conseil/commerce/tiers');
  assert.deepEqual(Object.fromEntries(returned.searchParams),{
   entityView:'organizations',partyId:party,partyRole:'client',
   'table.organizations.search':'Alba & fils','table.organizations.view':'cards',
   'table.organizations.filters':'{"status":{"values":["active"]}}','table.organizations.sort':'name','table.organizations.direction':'desc',
   'table.party-opportunities.search':'2026-04','table.party-opportunities.sort':'code','table.party-opportunities.direction':'asc',
  });
 }
});

test('the filtered return requires the exact confirmed party and opportunity and ignores ambiguous scope',()=>{
 const href=commercePartyOpportunityHref(tenant,party,opportunity,new URLSearchParams('partyRole=client&partyRole=supplier&table.organizations.view=kanban'),'client');
 assert.ok(href);
 const cursor=new URL(href,base).searchParams;
 assert.equal(commercePartyOpportunityReturnHref(tenant,opportunity,null,cursor),null);
 assert.equal(commercePartyOpportunityReturnHref(tenant,opportunity,other,cursor),null);
 assert.equal(commercePartyOpportunityReturnHref(tenant,other,party,cursor),null);
 assert.equal(commercePartyOpportunityReturnHref(tenant,opportunity,party,cursor),'/nexa-conseil/commerce/tiers?entityView=organizations&partyId='+party);
 cursor.append('sourcePartyId',party);
 assert.equal(commercePartyOpportunityReturnHref(tenant,opportunity,party,cursor),null);
 assert.equal(commercePartyOpportunityHref(tenant,'historical-label',opportunity,new URLSearchParams(),'all'),null);
});

test('the active Tiers list supplies origin scope and the opportunity drawer requires a confirmed party',()=>{
 const workspace=readFileSync('src/components/commerce/ThirdPartiesWorkspace.tsx','utf8');
 const detail=readFileSync('src/components/commerce/CommerceOpportunityDrawer.tsx','utf8');
 assert.ok(workspace.includes('commercePartyOpportunityHref(orgId,partyId,row.id,origin,role)'));
 assert.ok(workspace.includes("workspaceSearch.getAll('partyId').length===1?commerceRecordId(requestedParty):null"));
 assert.ok(detail.includes('commercePartyOpportunityReturnHref(orgId,data?.id,data?.linkedPartyId,searchParams)'));
 assert.ok(detail.includes('{copy.returnParty}'));
 assert.equal(getCommerceOpportunityDrawerCopy('FR').returnParty,'Revenir à la fiche du tiers');
 assert.equal(getCommerceOpportunityDrawerCopy('EN').returnParty,'Back to the third-party record');
});
