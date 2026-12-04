import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as contract from "../../src/lib/admin/adminSupportMandate.ts";

const organization="10000000-0000-4000-8000-000000000001",request="30000000-0000-4000-8000-000000000001";
const receipt={organization_id:organization,party:"platform",mandate:{id:request,state:"pending",requested_at:"2026-12-04T10:00:00Z",
 expires_at:"2026-12-04T12:00:00Z",reason:"Check synthetic access record",decision_reason:null}};
const input={organization,party:"platform",action:"request",id:request,reason:receipt.mandate.reason};
const source=readFileSync("src/lib/server/admin/supportMandateActions.ts","utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function mount(options:{demo?:boolean;simulation?:boolean;authority?:string;otherCompany?:boolean;data?:unknown;code?:string}={}){
 const calls:Array<[string,unknown,unknown]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "@/lib/admin/adminContext":{requireAdminSection:()=>null,activeAdminMembership:(value:unknown)=>Boolean(value)},
  "@/lib/admin/adminSupportMandate":contract,
  "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string,tenant?:string)=>({scope,
    authoritySource:options.authority??(scope==="platform"?"platform_superadmin":"tenant_owner"),
    activeTenantId:scope==="platform"?null:options.otherCompany?request:tenant,actorPlatformRole:scope==="platform"?"platform_superadmin":null,
    actorTenantMembership:scope==="tenant"?{status:"active",organization_id:tenant}:null})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({rpc:async(name:string,args:unknown,readOnly:unknown)=>{
   calls.push([name,args,readOnly]);return {data:options.data??receipt,error:options.code?{code:options.code}:null};
  }})},
 };
 const actions={} as {readSupportMandate(organization:string,party:contract.SupportParty):Promise<unknown>;saveSupportMandate(input:unknown):Promise<unknown>};
 new Function("require","exports",compiled)((name:string)=>modules[name],actions);
 return {actions,calls};
}

test("the request and its exact two-hour window are projected without credential, grant or object data",()=>{
 assert.deepEqual(contract.projectSupportMandate({...receipt,mandate:{...receipt.mandate,grant:"must-not-leak",session_id:"private"}},organization,"platform"),receipt);
 assert.equal(contract.projectSupportMandate({...receipt,mandate:{...receipt.mandate,expires_at:"2026-12-04T13:00:00Z"}},organization,"platform"),null);
 assert.equal(contract.projectSupportMandate({...receipt,organization_id:request},organization,"platform"),null);
 assert.equal(contract.projectSupportMandate(receipt,organization,"owner"),null);
 assert.equal(contract.supportMandateCommand({...input,action:"approve"}),null);
 assert.equal(contract.supportMandateCommand({...input,party:"owner"}),null);
});

test("the platform can only request via the canonical RPC and the named tenant owner decides",async()=>{
 const platform=mount();
 assert.deepEqual(await platform.actions.readSupportMandate(organization,"platform"),receipt);
 assert.deepEqual(await platform.actions.saveSupportMandate(input),{state:"saved",page:receipt});
 assert.deepEqual(platform.calls,[["p6_admin_support_mandate",{p_tenant:organization,p_party:"platform"},{get:true}],
  ["p6_admin_support_mandate_command",{p_tenant:organization,p_party:"platform",p_action:"request",p_request:request,p_reason:input.reason},undefined]]);
 const approved={...receipt,party:"owner",mandate:{...receipt.mandate,state:"approved",decision_reason:"Approve synthetic support"}};
 const owner=mount({data:approved});
 assert.deepEqual(await owner.actions.saveSupportMandate({...input,party:"owner",action:"approve",reason:"Approve synthetic support"}),{state:"saved",page:approved});
 const denied=mount({authority:"tenant_admin"});
 assert.deepEqual(await denied.actions.saveSupportMandate({...input,party:"owner",action:"approve"}),{state:"unavailable"});
 assert.deepEqual(denied.calls,[]);
});

test("other environments, simulation, wrong tenant and malformed or denied receipts cannot enable the product flow",async()=>{
 for(const options of [{demo:false},{simulation:true},{otherCompany:true}]){
  const run=mount(options);
  assert.equal(await run.actions.readSupportMandate(organization,"owner"),null);
  assert.deepEqual(run.calls,[]);
 }
 assert.deepEqual(await mount({code:"40001"}).actions.saveSupportMandate(input),{state:"conflict"});
 assert.deepEqual(await mount({data:{...receipt,mandate:{...receipt.mandate,id:organization}}}).actions.saveSupportMandate(input),{state:"unavailable"});
 const root=readFileSync("src/components/admin/AdminRoute.tsx","utf8");
 const company=readFileSync("src/components/admin/AdminOrganizationAdministration.tsx","utf8");
 assert.match(root,/authoritySource==="tenant_owner"[\s\S]*<AdminSupportMandate .*party="owner"/);
 assert.match(company,/<AdminSupportMandate organization=\{organization\} party="platform"/);
});
