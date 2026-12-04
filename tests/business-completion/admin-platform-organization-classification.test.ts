import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as ids from "../../src/lib/admin/adminInvitationClaim.ts";

const organization="10000000-0000-4000-8000-000000000001";
const requestId="10000000-0000-4000-8000-000000000007";
const reason="Archive synthetic administrative case";
const receipt={id:organization,status:"archived",revision:requestId,changed_at:"2026-12-04T10:00:00Z",reason};
const entry={id:organization,status:"archived",revision:requestId,changedAt:receipt.changed_at,reason};
const source=readFileSync("src/lib/server/admin/companyClassificationActions.ts","utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function submitted(values:Record<string,string>={}){
 const form=new FormData();
 for(const [key,value] of Object.entries({organization,revision:"",requestId,status:"archived",reason,...values}))
  form.set(key,value);
 return form;
}

function mount(options:{demo?:boolean;simulation?:boolean;authority?:string;tenant?:string;aal?:string;data?:unknown;error?:string}={}){
 const calls:Array<[string,unknown,unknown]>=[],sections:string[]=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "@/lib/admin/adminContext":{requireAdminSection:(_context:unknown,section:string)=>sections.push(section)},
  "@/lib/admin/adminInvitationClaim":ids,
  "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string)=>({scope,
   authoritySource:options.authority??"platform_superadmin",activeTenantId:options.tenant??null})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}},
   rpc:async(name:string,args:unknown,read:unknown)=>{
    calls.push([name,args,read]);return {data:options.data??receipt,error:options.error?{code:options.error}:null};
   },
  })},
 };
 const actions={} as {saveCompanyClassification(form:FormData):Promise<unknown>;readCompanyClassification(id:string):Promise<unknown>};
 new Function("require","exports",compiled)((name:string)=>modules[name],actions);
 return {actions,calls,sections};
}

test("the company sheet uses the administrative authority and exact read/write contracts",async()=>{
 const app=mount({data:{...receipt,owner:"must not be returned"}});
 assert.deepEqual(await app.actions.readCompanyClassification(organization),entry);
 assert.deepEqual(await app.actions.saveCompanyClassification(submitted({owner:"must not be sent"})),{state:"saved",entry});
 assert.deepEqual(app.sections,["organizations","organizations"]);
 assert.deepEqual(app.calls,[["p6_admin_company_classification",{p_organization:organization},{get:true}],
  ["p6_admin_set_company_classification",{p_organization:organization,p_expected_revision:null,p_status:"archived",
   p_reason:reason,p_request_id:requestId},undefined]]);
 const sheet=readFileSync("src/components/admin/AdminOrganizationDesignation.tsx","utf8");
 assert.match(sheet,/loaded\?\.id===organization&&[\s\S]*<AdminOrganizationClassification key=\{organization\}/);
});

test("classification is unavailable to non-platform, simulated, AAL1 and non-DEMO callers",async()=>{
 for(const options of [{authority:"tenant_owner"},{tenant:organization},{simulation:true},{aal:"aal1"},{demo:false}]){
  const app=mount(options);
  assert.equal(await app.actions.readCompanyClassification(organization),null);
  assert.deepEqual(await app.actions.saveCompanyClassification(submitted()),{state:"unavailable"});
  assert.deepEqual(app.calls,[]);
 }
});

test("wrong company, stale revision, incomplete audit receipt and invalid action never confirm a save",async()=>{
 assert.equal(await mount({data:{...receipt,id:requestId}}).actions.readCompanyClassification(organization),null);
 assert.deepEqual(await mount({error:"40001"}).actions.saveCompanyClassification(submitted()),{state:"conflict"});
 assert.deepEqual(await mount({data:{...receipt,reason:null,changed_at:null}}).actions.saveCompanyClassification(submitted()),{state:"unavailable"});
 const app=mount();
 assert.deepEqual(await app.actions.saveCompanyClassification(submitted({status:"suspend"})),{state:"invalid"});
 assert.deepEqual(await app.actions.saveCompanyClassification(submitted({revision:"invalid"})),{state:"invalid"});
 assert.deepEqual(app.calls,[]);
});
