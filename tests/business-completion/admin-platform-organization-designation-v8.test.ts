import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import * as designation from "../../src/lib/admin/adminPlatformOrganizationDesignation.ts";
import * as claim from "../../src/lib/admin/adminInvitationClaim.ts";
import * as requestSecurity from "../../src/lib/business/requestSecurity.ts";

const id="a1111111-1111-4111-8111-111111111111";
const endpoint="https://p6one.test/api/platform/admin/organizations/designation";
const rename={id,expectedName:"Existing company",name:"QA New name",reason:"Rename synthetic company"};

class AdminDenied extends Error {
 readonly code="FORBIDDEN";
 readonly status=403;
}

function route(result:{data:unknown;error?:{code:string;message:string}},simulated=false,platform=true){
 const calls:unknown[]=[];
 const {outputText}=ts.transpileModule(readFileSync("src/app/api/platform/admin/organizations/designation/route.ts","utf8"),
  {compilerOptions:{module:ts.ModuleKind.CommonJS}});
 const imports:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>simulated})},
  "next/server":{NextResponse:Response},
  "@/lib/admin/adminContext":{AdminDenied,requireAdminSection:()=>{
   if(!platform)throw new AdminDenied();
  }},
  "@/lib/admin/adminPlatformOrganizationDesignation":designation,
  "@/lib/admin/adminInvitationClaim":claim,
  "@/lib/business/requestSecurity":requestSecurity,
  "@/lib/server/admin/context":{getAdminContext:async()=>({activeTenantId:null,authoritySource:"platform_superadmin"})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"fixture-simulation"},
  "@/lib/supabase/server":{createClient:async()=>({rpc:async(...args:unknown[])=>{calls.push(args);return result;}})},
 };
 const port=createRequire(import.meta.url);
 const handlers={} as {GET(request:Request):Promise<Response>;PATCH(request:Request):Promise<Response>};
 new Function("require","exports",outputText)((path:string)=>imports[path]??port(path),handlers);
 return {calls,
  get(site="same-origin"){return handlers.GET(new Request(endpoint+"?organization="+id,{headers:{"sec-fetch-site":site}}));},
  update(body:unknown=rename,origin="https://p6one.test"){
   return handlers.PATCH(new Request(endpoint,{method:"PATCH",headers:{origin,"sec-fetch-site":"same-origin"},body:JSON.stringify(body)}));
  },
 };
}

test("administrative designation projects only the selected company's identity and allows no alternate payload",async()=>{
 const get=route({data:{id,name:rename.expectedName,owner:"private"}});
 const read=await get.get();
 assert.equal(read.status,200);
 assert.equal(read.headers.get("Cache-Control"),"private, no-store");
 assert.deepEqual(await read.json(),{id,name:rename.expectedName});
 assert.deepEqual(get.calls,[["p6_admin_organization_designation",{p_organization:id}]]);

 const patch=route({data:{id,name:rename.name,reason:"private"}});
 const updated=await patch.update({...rename,name:" "+rename.name+" "});
 assert.equal(updated.status,200);
 assert.deepEqual(await updated.json(),{id,name:rename.name});
 assert.deepEqual(patch.calls,[["p6_admin_rename_organization",{
  p_organization:id,p_expected_name:rename.expectedName,p_name:rename.name,p_reason:rename.reason,
 }]]);
 const invalid=route({data:null});
 assert.equal((await invalid.update({...rename,slug:"new-slug"})).status,400);
 assert.equal((await invalid.update({...rename,name:"Embedded\nline"})).status,400);
 assert.equal(invalid.calls.length,0);
});

test("non-platform, cross-origin and simulated sessions stop before the command",async()=>{
 const restricted=route({data:null},true);
 assert.equal((await restricted.get()).status,403);
 assert.equal((await restricted.update()).status,403);
 assert.deepEqual(restricted.calls,[]);
 const tenant=route({data:null},false,false);
 assert.equal((await tenant.update()).status,403);
 assert.deepEqual(tenant.calls,[]);
 const origin=route({data:null});
 assert.equal((await origin.get("same-site")).status,403);
 assert.equal((await origin.update(rename,"https://other.example.test")).status,403);
 assert.deepEqual(origin.calls,[]);
});

test("database denials, optimistic lock conflicts and invalid receipts are never reported as success",async()=>{
 for(const item of [
  {result:{data:null,error:{code:"42501",message:"MFA_REQUIRED"}},status:403},
  {result:{data:null,error:{code:"P0002",message:"NOT_FOUND"}},status:404},
  {result:{data:null,error:{code:"40001",message:"ORGANIZATION_CONFLICT"}},status:409},
  {result:{data:null,error:{code:"PGRST202",message:"Missing RPC"}},status:503},
  {result:{data:{id,name:"Wrong name"}},status:503},
 ])assert.equal((await route(item.result).update()).status,item.status);
});

test("the Golden organization drawer mounts the designation form only for candidate QA entries",()=>{
 const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 const component=readFileSync("src/components/admin/AdminOrganizationDesignation.tsx","utf8");
 assert.match(workspace,/selectedOrganization\.slug\.startsWith\("qa-"\)&&\s*<AdminOrganizationDesignation/);
 assert.match(component,/method:"PATCH",cache:"no-store"/);
 assert.match(component,/expectedName:loaded.name/);
 assert.match(component,/response.status===409\?"conflict"/);
 assert.match(component,/router\.refresh\(\)/);
});
