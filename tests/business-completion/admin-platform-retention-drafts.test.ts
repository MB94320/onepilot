import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as contract from "../../src/lib/admin/adminPlatformRetentionDrafts.ts";

const draft={category:"qa-test",basis:"Test rationale",months:12,state:"draft",revision:"2026-12-04T10:00:00+00:00"};
const source=readFileSync("src/lib/server/admin/platformRetentionDraftActions.ts","utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function submitted(values:Record<string,string>={}){
 const form=new FormData();
 for(const [key,value] of Object.entries({action:"create",category:draft.category,basis:draft.basis,months:"12",reason:"Internal retention test",...values}))form.set(key,value);
 return form;
}

function mount(options:{demo?:boolean;simulation?:boolean;authority?:string;aal?:string;data?:unknown;error?:string}={}){
 const calls:Array<[string,unknown]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "@/lib/admin/adminContext":{requireAdminSection:(_context:unknown,section:string)=>assert.equal(section,"settings")},
  "@/lib/admin/adminPlatformRetentionDrafts":contract,
  "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string)=>{assert.equal(scope,"platform");return {scope,authoritySource:options.authority??"platform_superadmin",activeTenantId:null};}},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}},
   rpc:async(name:string,args:unknown)=>{calls.push([name,args]);return {data:options.data??draft,error:options.error?{code:options.error}:null};},
  })},
 };
 const action={} as {savePlatformRetentionDraft(form:FormData):Promise<unknown>;readPlatformRetentionDrafts(after:string|null):Promise<unknown>};
 new Function("require","exports",compiled)((name:string)=>modules[name],action);
 return {action,calls};
}

test("the retained configuration is a test-only draft without a write path to tenant, active state or purge",async()=>{
 const run=mount();
 assert.deepEqual(await run.action.savePlatformRetentionDraft(submitted({action_after_expiry:"delete_candidate",organization_id:"tenant",status:"active"})),{state:"saved",draft});
 assert.deepEqual(run.calls,[["p6_admin_retention_draft_save",{p_action:"create",p_category:draft.category,p_basis:draft.basis,p_months:12,p_revision:null,p_reason:"Internal retention test"}]]);
 const invalid:Record<string,string>[]=[{action:"publish"},{category:"live"},{months:"1.5"},{months:"1201"},{reason:"short"}];
 for(const change of invalid)
  assert.equal(contract.retentionDraftCommand(submitted(change)),null);
});

test("non-DEMO, simulated, ordinary and AAL1 sessions cannot invoke either RPC",async()=>{
 for(const options of [{demo:false},{simulation:true},{authority:"tenant_admin"},{aal:"aal1"}]){
  const run=mount(options);
  assert.deepEqual(await run.action.savePlatformRetentionDraft(submitted()),{state:"unavailable"});
  assert.equal(await run.action.readPlatformRetentionDrafts(null),null);
  assert.deepEqual(run.calls,[]);
 }
});

test("edit and archive use an expected revision, and Settings renders only a validated page",async()=>{
 const archived={...draft,state:"archived"};
 const run=mount({data:archived});
 assert.deepEqual(await run.action.savePlatformRetentionDraft(submitted({action:"archive",revision:draft.revision})),{state:"saved",draft:archived});
 assert.deepEqual(run.calls,[["p6_admin_retention_draft_save",{p_action:"archive",p_category:draft.category,p_basis:null,p_months:null,p_revision:draft.revision,p_reason:"Internal retention test"}]]);
 assert.deepEqual(await mount({error:"40001"}).action.savePlatformRetentionDraft(submitted({action:"update",revision:draft.revision})),{state:"conflict"});
 assert.deepEqual(await mount({data:{...draft,months:99}}).action.savePlatformRetentionDraft(submitted()),{state:"unavailable"});
 const read=mount({data:{drafts:[{...draft,provider_secret:"omit"}],next_after:null}});
 assert.deepEqual(await read.action.readPlatformRetentionDrafts(null),{drafts:[draft],nextAfter:null});
 assert.equal(contract.projectRetentionDraftPage({drafts:[archived],next_after:null},null),null);
 assert.equal(contract.projectRetentionDraftPage({drafts:[draft],next_after:null},draft.category),null);
 const adminRoute=readFileSync("src/components/admin/AdminRoute.tsx","utf8");
 assert.match(adminRoute,/isPlatformSettings\?readPlatformRetentionDrafts\(null\):null/);
 assert.match(adminRoute,/retentionDrafts&&<AdminPlatformRetentionDrafts initial=\{retentionDrafts\}/);
});
