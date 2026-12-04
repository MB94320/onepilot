import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as ids from "../../src/lib/admin/adminInvitationClaim.ts";

const company="10000000-0000-4000-8000-000000000001";
const actor="10000000-0000-4000-8000-000000000002";
const owner="10000000-0000-4000-8000-000000000003";
const candidate="10000000-0000-4000-8000-000000000004";
const requestId="10000000-0000-4000-8000-000000000007";
const reason="Promouvoir un administrateur de recette";
const page={organization_id:company,owner_id:owner,owner_name:"Propriétaire de recette",available:true,
 candidates:[{id:candidate,name:"Administrateur de recette",email:"private@example.test"}],next_after:null};
const receipt={organization_id:company,previous_owner:owner,owner_id:candidate,request_id:requestId};
const source=readFileSync("src/lib/server/admin/companyOwnerActions.ts","utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function submitted(values:Record<string,string>={}){
 const form=new FormData();
 for(const [key,value] of Object.entries({organization:company,current:owner,target:candidate,requestId,reason,...values}))
  form.set(key,value);
 return form;
}

function mount(options:{demo?:boolean;simulation?:boolean;authority?:string;tenant?:string;aal?:string;data?:unknown;error?:string}={}){
 const calls:Array<[string,unknown,unknown]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "@/lib/admin/adminContext":{requireAdminSection:(_context:unknown,section:string)=>assert.equal(section,"organizations")},
  "@/lib/admin/adminInvitationClaim":ids,
  "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string)=>({scope,actorId:actor,
   authoritySource:options.authority??"platform_superadmin",activeTenantId:options.tenant??null})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}},
   rpc:async(name:string,args:unknown,read:unknown)=>{
    calls.push([name,args,read]);
    return {data:options.data??(name==="p6_admin_company_owner_options"?page:receipt),error:options.error?{code:options.error}:null};
   },
  })},
 };
 const actions={} as {transferCompanyOwner(form:FormData):Promise<unknown>;readCompanyOwnerOptions(id:string,after:string|null):Promise<unknown>};
 new Function("require","exports",compiled)((name:string)=>modules[name],actions);
 return {actions,calls};
}

test("the company sheet uses the existing platform context and the exact transfer receipt",async()=>{
 const app=mount();
 assert.deepEqual(await app.actions.readCompanyOwnerOptions(company,null),{ownerId:owner,ownerName:"Propriétaire de recette",
  available:true,candidates:[{id:candidate,name:"Administrateur de recette"}],next:null});
 assert.deepEqual(await app.actions.transferCompanyOwner(submitted({slug:"must not be sent"})),{state:"saved",ownerId:candidate});
 assert.deepEqual(app.calls,[["p6_admin_company_owner_options",{p_company:company,p_after:null},undefined],
  ["p6_admin_transfer_company_owner",{p_company:company,p_expected_owner:owner,p_next_owner:candidate,
   p_reason:reason,p_request_id:requestId},undefined]]);
 const sheet=readFileSync("src/components/admin/AdminOrganizationDesignation.tsx","utf8");
 assert.match(sheet,/loaded\?\.id===organization&&[\s\S]*<AdminOrganizationOwner key=\{organization\}/);
});

test("membership authority, simulations, lower assurance and a different environment cannot trigger the command",async()=>{
 for(const options of [{authority:"tenant_owner"},{tenant:company},{simulation:true},{aal:"aal1"},{demo:false}]){
  const app=mount(options);
  assert.equal(await app.actions.readCompanyOwnerOptions(company,null),null);
  assert.deepEqual(await app.actions.transferCompanyOwner(submitted()),{state:"denied"});
  assert.deepEqual(app.calls,[]);
 }
 const app=mount();
 assert.deepEqual(await app.actions.transferCompanyOwner(submitted({target:actor})),{state:"denied"});
 assert.deepEqual(app.calls,[]);
});

test("unrelated candidates, stale ownership and a different receipt cannot confirm a transfer",async()=>{
 assert.equal(await mount({data:{...page,candidates:[{id:actor,name:"Founder"}]}}).actions.readCompanyOwnerOptions(company,null),null);
 assert.equal(await mount({data:{...page,candidates:[{id:candidate,name:"not-a-label@example.test"}]}}).actions.readCompanyOwnerOptions(company,null),null);
 assert.equal(await mount({data:{...page,organization_id:actor}}).actions.readCompanyOwnerOptions(company,null),null);
 assert.deepEqual(await mount({error:"40001"}).actions.transferCompanyOwner(submitted()),{state:"conflict"});
 assert.deepEqual(await mount({data:{...receipt,owner_id:actor}}).actions.transferCompanyOwner(submitted()),{state:"unavailable"});
 assert.deepEqual(await mount().actions.transferCompanyOwner(submitted({current:candidate})),{state:"invalid"});
});
