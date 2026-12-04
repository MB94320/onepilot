import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchThirdPartyConsultation,thirdPartyConsultationHref,thirdPartyDelegationObject} from '../../src/lib/business/thirdPartyConsultation.ts';
import {adminBusinessObjectDelegationOffers,adminPublishedOrderDelegationOffers,validAdminAccessDelegationPayload} from '../../src/lib/admin/adminAccessDelegation.ts';

const tenant='10000000-0000-4000-8000-000000000001';
const another='10000000-0000-4000-8000-000000000002';
const recipient='20000000-0000-4000-8000-000000000001';
const id='30000000-0000-4000-8000-000000000001';
const name='Synthetic company';
const end='2026-12-05T11:00:00Z';

test('consultation binds the exact organization, third party and role to the read',async()=>{
 const data={organizationId:tenant,id,role:'client',legalName:name};
 const result=await fetchThirdPartyConsultation(async args=>{
  assert.deepEqual(args,{p_tenant:tenant,p_scope:'client',p_object:id});
  return {data,error:null};
 },tenant,'client',id);
 assert.deepEqual(result,{status:200,data});
 for(const wrong of [{...data,organizationId:another},{...data,role:'supplier'},
  {...data,id:another},{...data,email:'private@example.test'}]){
  assert.equal((await fetchThirdPartyConsultation(async()=>({data:wrong,error:null}),tenant,'client',id)).status,503);
 }
});

test('consultation distinguishes a denial and a service outage, and avoids a call for unsupported roles',async()=>{
 assert.equal((await fetchThirdPartyConsultation(async()=>({data:null,error:{code:'42501'}}),tenant,'supplier',id)).status,403);
 assert.equal((await fetchThirdPartyConsultation(async()=>({data:null,error:{code:'PGRST202'}}),tenant,'supplier',id)).status,503);
 assert.equal((await fetchThirdPartyConsultation(async()=>{assert.fail('unexpected RPC');},tenant,'prospect',id)).status,400);
 assert.equal(thirdPartyConsultationHref('tenant','supplier',id),`/tenant/tiers-consultation/supplier/${id}`);
 assert.equal(thirdPartyConsultationHref('tenant','prospect',id),null);
 assert.equal(thirdPartyDelegationObject(`/tenant/commerce/tiers?partyId=${id}`,'tenant','client'),id);
 assert.equal(thirdPartyDelegationObject(`/tenant/tiers-consultation/supplier/${id}`,'tenant','supplier'),id);
 assert.equal(thirdPartyDelegationObject(`/tenant/tiers-consultation/supplier/${id}`,'tenant','client'),null);
 assert.equal(thirdPartyDelegationObject(`/other/commerce/tiers?partyId=${id}`,'tenant','client'),null);
 assert.equal(thirdPartyDelegationObject(`/tenant/commerce/tiers?partyId=${id}&partyId=${another}`,'tenant','client'),null);
});

test('the common delegable offer preserves role, action, identity, duration and published orders',()=>{
 const offer=(scope:string,maxEnd:string|null=end)=>({
  organization_id:tenant,user_id:recipient,scope_key:scope,scope_id:id,checked_at:'2026-12-05T10:00:00Z',
  options:[{module_key:'commerce',permission_key:'READ',scope_key:scope,max_ends_at:maxEnd}],
 });
 assert.equal(adminBusinessObjectDelegationOffers(offer('client'),tenant,recipient,id,'client')?.[0].max_ends_at,end);
 assert.equal(adminBusinessObjectDelegationOffers(offer('client'),tenant,recipient,id,'supplier'),null);
 assert.equal(adminBusinessObjectDelegationOffers(offer('supplier',null),tenant,recipient,id,'supplier'),null);
 assert.equal(adminBusinessObjectDelegationOffers(offer('supplier'),tenant,recipient,another,'supplier'),null);
 assert.equal(adminPublishedOrderDelegationOffers(offer('contract'),tenant,recipient,id)?.length,1);
 const selection={module_key:'commerce',scope_key:'client',scope_id:id};
 assert.equal(validAdminAccessDelegationPayload('create_access_delegation',{...selection,permission_key:'READ',ends_at:end}),true);
 assert.equal(validAdminAccessDelegationPayload('create_access_delegation',{...selection,permission_key:'READ',ends_at:null}),false);
 assert.equal(validAdminAccessDelegationPayload('create_access_delegation',{...selection,permission_key:'WRITE',ends_at:end}),false);
});
