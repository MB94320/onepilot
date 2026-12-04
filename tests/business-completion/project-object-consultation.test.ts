import assert from "node:assert/strict";
import test from "node:test";
import {fetchProjectObjectSummary,projectObjectConsultationHref,projectObjectDelegationId} from "../../src/lib/projects/projectObjectConsultation.ts";
import {adminBusinessObjectDelegationOffers,validAdminAccessDelegationPayload} from "../../src/lib/admin/adminAccessDelegation.ts";

const tenant="10000000-0000-4000-8000-000000000001";
const recipient="20000000-0000-4000-8000-000000000001";
const object="30000000-0000-4000-8000-000000000001";

test("the project object reader applies the exact scope and rejects private fields, identifiers or states",async()=>{
 const valid={organizationId:tenant,id:object,scope:"portfolio",code:"PF-01",name:"Synthetic portfolio",status:"active"};
 const result=await fetchProjectObjectSummary(async args=>{
  assert.deepEqual(args,{p_tenant:tenant,p_scope:"portfolio",p_object:object});
  return {data:valid,error:null};
 },tenant,"portfolio",object);
 assert.deepEqual(result,{status:200,data:valid});
 for(const data of [{...valid,organizationId:recipient},{...valid,id:recipient},{...valid,scope:"lot"},
  {...valid,ownerEmployeeId:recipient},{...valid,projects:[]},{...valid,status:"inactive"}]){
  assert.equal((await fetchProjectObjectSummary(async()=>({data,error:null}),tenant,"portfolio",object)).status,503);
 }
 assert.equal((await fetchProjectObjectSummary(async()=>({data:null,error:{code:"42501"}}),tenant,"lot",object)).status,403);
 assert.equal((await fetchProjectObjectSummary(async()=>{assert.fail("Unexpected RPC");},tenant,"document",object)).status,400);
});

test("the object selector and existing command bind portfolio and lot to Projects READ and a finite expiry",()=>{
 const url=projectObjectConsultationHref("tenant","lot",object);
 assert.ok(url);
 assert.equal(projectObjectDelegationId(url,"tenant","lot"),object);
 assert.equal(projectObjectDelegationId(url,"foreign","lot"),null);
 assert.equal(projectObjectDelegationId(url,"tenant","portfolio"),null);
 const expires="2026-12-05T11:00:00Z";
 for(const scope of ["portfolio","lot"] as const){
  const option={module_key:"projects",permission_key:"READ",scope_key:scope};
  const offer={organization_id:tenant,user_id:recipient,scope_key:scope,scope_id:object,
   checked_at:"2026-12-05T10:00:00Z",options:[{...option,max_ends_at:expires}]};
  assert.equal(adminBusinessObjectDelegationOffers(offer,tenant,recipient,object,scope)?.length,1);
  assert.equal(adminBusinessObjectDelegationOffers({...offer,scope_id:recipient},tenant,recipient,object,scope),null);
  const payload={...option,scope_id:object,ends_at:expires};
  assert.ok(validAdminAccessDelegationPayload("create_access_delegation",payload));
  assert.equal(validAdminAccessDelegationPayload("create_access_delegation",{...payload,permission_key:"WRITE"}),false);
  assert.equal(validAdminAccessDelegationPayload("create_access_delegation",{...payload,module_key:"finance"}),false);
  assert.equal(validAdminAccessDelegationPayload("create_access_delegation",{...payload,ends_at:null}),false);
 }
});
