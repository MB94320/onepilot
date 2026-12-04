import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as drafts from "../../src/lib/admin/adminPlatformPlanDrafts.ts";

const code="qa-draft-test";
const draft={code,name:"Draft name",description:"Internal description",status:"draft",revision:"2026-12-04T10:00:00+00:00"};
const source=readFileSync("src/lib/server/admin/platformPlanDraftActions.ts","utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function submitted(values:Record<string,string>={}){
 const form=new FormData();
 for(const [key,value] of Object.entries({action:"create",code,name:"Draft name",description:"Internal description",reason:"Internal test draft",...values}))form.set(key,value);
 return form;
}

function mount(options:{demo?:boolean;simulation?:boolean;authority?:string;aal?:string;data?:unknown;error?:string}={}){
 const calls:Array<[string,unknown]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "@/lib/admin/adminContext":{requireAdminSection:(_context:unknown,section:string)=>assert.equal(section,"plans")},
  "@/lib/admin/adminPlatformPlanDrafts":drafts,
  "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string)=>{assert.equal(scope,"platform");return {authoritySource:options.authority??"platform_superadmin",activeTenantId:null};}},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
  "@/lib/supabase/server":{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}},
   rpc:async(name:string,args:unknown)=>{calls.push([name,args]);return {data:options.data??draft,error:options.error?{code:options.error}:null};},
  })},
 };
 const action={} as {savePlatformPlanDraft(form:FormData):Promise<unknown>;readPlatformPlanDrafts(after:string|null):Promise<unknown>};
 new Function("require","exports",compiled)((name:string)=>modules[name],action);
 return {action,calls};
}

test("draft commands keep terms, entitlements and publication fields outside the write contract",async()=>{
 const run=mount();
 const result=await run.action.savePlatformPlanDraft(submitted({name:" Draft name ",is_public:"true",price:"100",entitlements:"finance"}));
 assert.deepEqual(result,{state:"saved",draft});
 assert.deepEqual(run.calls,[["p6_admin_plan_draft_save",{p_action:"create",p_code:code,p_name:draft.name,
  p_description:draft.description,p_expected_revision:null,p_reason:"Internal test draft"}]]);
 assert.equal(drafts.parsePlatformPlanDraftCommand(submitted({code:"pro"})),null);
 assert.equal(drafts.parsePlatformPlanDraftCommand(submitted({action:"publish"})),null);
 assert.equal(drafts.parsePlatformPlanDraftCommand(submitted({action:"update"})),null);
});

test("the platform actions fail closed before RPC on non-DEMO, simulated, ordinary or lower-assurance sessions",async()=>{
 for(const options of [{demo:false},{simulation:true},{authority:"tenant_admin"},{aal:"aal1"}]){
  const run=mount(options);
  assert.deepEqual(await run.action.savePlatformPlanDraft(submitted()),{state:"unavailable"});
  assert.equal(await run.action.readPlatformPlanDrafts(null),null);
  assert.deepEqual(run.calls,[]);
 }
});

test("revision conflicts and mismatched receipts are distinguished from a successful save",async()=>{
  assert.deepEqual(await mount({error:"40001"}).action.savePlatformPlanDraft(submitted()),{state:"conflict"});
  assert.deepEqual(await mount({data:{...draft,code:"qa-draft-other"}}).action.savePlatformPlanDraft(submitted()),{state:"unavailable"});
  const archived={...draft,status:"archived"};
  const run=mount({data:archived});
  assert.deepEqual(await run.action.savePlatformPlanDraft(submitted({action:"archive",revision:draft.revision})),{state:"saved",draft:archived});
  assert.deepEqual(run.calls,[["p6_admin_plan_draft_save",{p_action:"archive",p_code:code,p_name:null,p_description:null,
   p_expected_revision:draft.revision,p_reason:"Internal test draft"}]]);
});

test("the Plans route serves only a verified draft page and rejects malformed cursors",async()=>{
 const run=mount({data:{drafts:[{...draft,price:999,is_public:true}],next_after:null}});
 assert.deepEqual(await run.action.readPlatformPlanDrafts(null),{drafts:[draft],nextAfter:null});
 assert.deepEqual(run.calls,[["p6_admin_plan_drafts",{p_after:null}]]);
 assert.equal(await run.action.readPlatformPlanDrafts("pro"),null);
 assert.equal(drafts.platformPlanDraftPage({drafts:[draft],next_after:code},null),null);
 assert.equal(drafts.platformPlanDraftPage({drafts:[draft],next_after:null},code),null);
 const adminRoute=readFileSync("src/components/admin/AdminRoute.tsx","utf8");
 assert.match(adminRoute,/scope==="platform"&&authorizedSection==="plans"\?readPlatformPlanDrafts\(null\):null/);
 assert.match(adminRoute,/if\(planDrafts\).*<AdminPlatformPlanDrafts initial=\{planDrafts\}/);
});
