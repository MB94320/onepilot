import { createRequire } from "node:module";
import {createElement,type ComponentType} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import ts from "typescript";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { resolveAdminContext } from "../../src/lib/admin/adminContext.ts";
import { parsePlatformOrganizationLookup } from "../../src/lib/admin/platformOrganizationLookup.ts";
import { adminOrganizationPaginationSearch } from "../../src/components/admin/adminOrganizationsWorkspace.ts";
import { adminServerPageHref } from "../../src/lib/admin/adminUsersWorkspace.ts";
import { readAdminModel } from "../../src/lib/server/admin/readModelCore.ts";

const record={id:"a1111111-1111-4111-8111-111111111111",name:"Nexa (100%)+",slug:"nexa-demo",type:"company",created_at:"2026-11-14T12:34:56Z"};
const platform=resolveAdminContext({scope:"platform",actorId:"fixture-founder",founder:true,tenant:null,membership:null,entitled:true,entitlements:[]});
const tenant=resolveAdminContext({scope:"tenant",actorId:"fixture-founder",founder:true,
 tenant:{id:record.id,name:record.name,reference:record.slug},membership:null,entitled:true,entitlements:[]});
const recordPath="/platform/admin/organizations";

function fixture(response:unknown={scope:"platform",offset:50,limit:50,total:51,rows:[record]},status=200,legacy=false){
 const requests:Array<{url:URL;body:unknown;method:string|undefined}>=[];
 const database=createClient("https://platform-fixture.example.invalid","public-fixture-key",{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
  global:{fetch:async(input,init)=>{
   const url=new URL(input instanceof Request?input.url:input.toString());
   const body=typeof init?.body==="string"?JSON.parse(init.body):null;
   requests.push({url,body,method:init?.method});
   if(!url.pathname.endsWith("/rpc/p6_admin_platform_organization_registry"))
    throw new Error("Company registries must never fall back to membership RLS");
   if(legacy&&String(body?.p_field).startsWith("registry"))
    return Response.json({code:"22023",message:"VALIDATION_ERROR"},{status:400});
   return Response.json(response,{status});
  }},
 }) as unknown as Parameters<typeof readAdminModel>[0];
 return {database,requests};
}

test("search criteria are canonical and reject duplicate parameters",()=>{
 assert.deepEqual(parsePlatformOrganizationLookup(undefined,undefined),{state:"none"});
 assert.deepEqual(parsePlatformOrganizationLookup("  ","name"),{state:"none"});
 assert.deepEqual(parsePlatformOrganizationLookup(record.id.toUpperCase(),"reference"),{state:"search",field:"reference",value:record.id});
 for(const [text,field] of [
  [["one","two"],"name"],["Nexa",["name","slug"]],["Nexa","billing"],["x\n","name"],["x".repeat(121),"name"],
 ])assert.deepEqual(parsePlatformOrganizationLookup(text,field),{state:"invalid"});
 assert.deepEqual(parsePlatformOrganizationLookup("A1111111-1111-","reference"),{
  state:"invalid",correction:{field:"reference",value:"A1111111-1111-"},
 });
});

test("the actual SDK sends a literal filter to the administrative RPC before counting and paginating",async()=>{
 const {database,requests}=fixture();
 const read=await readAdminModel(database,platform,"organizations",1,parsePlatformOrganizationLookup(record.name,"name"));
 assert.equal(requests.length,1);
 assert.equal(requests[0].url.pathname,"/rest/v1/rpc/p6_admin_platform_organization_registry");
 assert.equal(requests[0].method,"POST");
 assert.deepEqual(requests[0].body,{p_offset:50,p_field:"registry_name",p_query:record.name});
 assert.deepEqual(read.rows,[{...record,organization:record.name}]);
 assert.equal(read.total,51);
 assert.equal(read.limited,true);
});

test("exact UUID and slug use distinct filters, and tenant or invalid criteria never reach the register",async()=>{
 const {database,requests}=fixture({scope:"platform",offset:0,limit:50,total:1,rows:[record]});
 const exact=parsePlatformOrganizationLookup(record.id,"reference");
 await assert.rejects(readAdminModel(database,tenant,"organizations",0,exact),/ROLE_DENIED/);
 assert.equal(requests.length,0);
 const invalid=await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup(record.id.slice(0,-1),"reference"));
 assert.deepEqual(invalid.rows,[]);
 assert.equal(requests.length,0);
 const exactResult=await readAdminModel(database,platform,"organizations",0,exact);
 assert.equal(exactResult.total,1);
 assert.deepEqual(requests[0].body,{p_offset:0,p_field:"registry_reference",p_query:record.id});
 await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup("nexa-","slug"));
 assert.deepEqual(requests[1].body,{p_offset:0,p_field:"registry_slug",p_query:"nexa-"});
});

test("the legacy fallback preserves the page and reports partial coverage, never retries a denial",async()=>{
 const {database,requests}=fixture(undefined,200,true);
 const read=await readAdminModel(database,platform,"organizations",1);
 assert.deepEqual(requests.map(request=>request.body),[
  {p_offset:50,p_field:"registry",p_query:null},{p_offset:50,p_field:null,p_query:null},
 ]);
 assert.equal("organizationRegistryPartial" in read&&read.organizationRegistryPartial,true);
 assert.equal(read.total,51);
 const denied=fixture({code:"42501",message:"MFA_REQUIRED"},403);
 const blocked=await readAdminModel(denied.database,platform,"organizations",0);
 assert.ok(blocked.unavailable);
 assert.equal(denied.requests.length,1);
 assert.match(readFileSync('src/app/api/platform/admin/organization-contract/route.ts','utf8'),/p_offset:0,p_field:"reference",p_query:organization/);
});

test("a missing administrative RPC is unavailable for both the list and exact lookup",async()=>{
 const first=fixture({code:"PGRST202",message:"Missing p6_admin_platform_organization_registry"},404);
 for(const lookup of [undefined,parsePlatformOrganizationLookup(record.id,"reference")]){
  const blocked=await readAdminModel(first.database,platform,"organizations",0,lookup);
  assert.ok(blocked.unavailable);
  assert.deepEqual(blocked.rows,[]);
 }
 assert.equal(first.requests.length,2);
 assert.ok(first.requests.every(request=>request.url.pathname.endsWith("/rpc/p6_admin_platform_organization_registry")));
 const second=fixture({scope:"platform",offset:0,limit:50,total:0,rows:[]});
 const empty=await readAdminModel(second.database,platform,"organizations",0,parsePlatformOrganizationLookup("zzz","name"));
 assert.equal(empty.unavailable,null);
 assert.equal(empty.total,0);
 assert.deepEqual(empty.rows,[]);
});

test("server filters survive F5, exact drawer selection, and switching result pages",()=>{
 const query=new URLSearchParams({org_query:"Nexa (100%)+",org_field:"name",admin_organization:record.id,page:"1"});
 const refreshed=new URL(recordPath+"?"+query.toString(),"http://local.invalid");
 const paged=new URL(adminServerPageHref(recordPath,adminOrganizationPaginationSearch(refreshed.searchParams),2),"http://local.invalid");
 assert.equal(paged.searchParams.get("org_query"),"Nexa (100%)+");
 assert.equal(paged.searchParams.get("org_field"),"name");
 assert.equal(paged.searchParams.get("page"),"2");
 assert.equal(paged.searchParams.has("admin_organization"),false);
 const page=readFileSync("src/app/platform/admin/[section]/page.tsx","utf8");
 const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 const form=readFileSync("src/components/admin/AdminPlatformOrganizationLookup.tsx","utf8");
 assert.match(page,/section==="organizations"\?parsePlatformOrganizationLookup/);
 assert.match(workspace,/isOrganizations&&organizationLookup&&<AdminPlatformOrganizationLookup/);
 assert.match(form,/<form action="\/platform\/admin\/organizations" method="get"/);
});

test("an incompatible exact-reference receipt is treated as an unavailable source",async()=>{
 const foreign={...record,id:"b1111111-1111-4111-8111-111111111111"};
 const {database,requests}=fixture({scope:"platform",offset:0,limit:50,total:1,rows:[foreign]});
 const result=await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup(record.id,"reference"));
 assert.equal(requests.length,1);
 assert.ok(result.unavailable);
 assert.deepEqual(result.rows,[]);
 assert.equal(result.total,0);
});

test("the administrative registry uses only its administrative RPC, transmitting literal exact filters",async()=>{
 const calls:unknown[]=[];
 const database={
  rpc:async(name:string,args:unknown)=>{
   calls.push({name,args});
   return {data:{scope:"platform",offset:0,limit:50,total:1,rows:[{...record,owner_user_id:"private"}]},error:null};
  },
  from:()=>{throw new Error("legacy RLS must not run when the RPC returns valid results");},
 } as unknown as Parameters<typeof readAdminModel>[0];
 const exact=parsePlatformOrganizationLookup(record.id,"reference");
 const result=await readAdminModel(database,platform,"organizations",0,exact);
 assert.deepEqual(result.rows,[{...record,organization:record.name}]);
 assert.deepEqual(calls,[{name:"p6_admin_platform_organization_registry",args:{
  p_offset:0,p_field:"registry_reference",p_query:record.id,
 }}]);
});

test("an active administrative RPC denial or wrong receipt must never fall back to another source",async()=>{
 for(const receipt of [
  {data:null,error:{code:"42501",message:"MFA_REQUIRED"}},
  {data:null,error:{code:"PGRST202",message:"Another missing RPC"}},
  {data:{scope:"tenant",offset:0,limit:50,total:1,rows:[record]},error:null},
  {data:{scope:"platform",offset:0,limit:50,total:2,rows:[record]},error:null},
  {data:{scope:"platform",offset:0,limit:50,total:1,rows:[{...record,id:"a1111111-1111-4111-8111-111111111112"}]},error:null},
 ]){
  const database={rpc:async()=>receipt,from:()=>{throw new Error("no fallback");}} as unknown as Parameters<typeof readAdminModel>[0];
  const result=await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup(record.id,"reference"));
  assert.ok(result.unavailable);
  assert.deepEqual(result.rows,[]);
 }
});

test("the invalid reference form shows the submitted text and selected field without claiming any result",()=>{
 const compiled=ts.transpileModule(readFileSync("src/components/admin/AdminPlatformOrganizationLookup.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 const lookup=parsePlatformOrganizationLookup("A1111111-1111-","reference");
 const imports:Record<string,unknown>={
  "next/link":{default:"a"},
  "@/components/golden/GoldenPage":{},
  "@/components/p6/P6Primitives":{P6Button:"button",P6CoverageNotice:"aside"},
  "@/lib/admin/platformOrganizationLookup":{platformOrganizationLookupFields:["name","slug","reference"]},
 };
 const require=createRequire(import.meta.url);
 const page={} as {AdminPlatformOrganizationLookup:ComponentType<{lookup:typeof lookup;total:number;language:"FR"|"EN"}>};
 new Function("require","exports",compiled)((path:string)=>imports[path]??require(path),page);
 const rendered=renderToStaticMarkup(createElement(page.AdminPlatformOrganizationLookup,{lookup,total:0,language:"EN"}));
 assert.match(rendered,/<option value="reference" selected="">Exact reference/);
 assert.match(rendered,/<input[^>]*name="org_query"[^>]*value="A1111111-1111-"/);
 assert.match(rendered,/enter its complete UUID/);
 assert.doesNotMatch(rendered,/results in the register/);
 const exactLookup=parsePlatformOrganizationLookup(record.id,"reference");
 const french=renderToStaticMarkup(createElement(page.AdminPlatformOrganizationLookup,{lookup:exactLookup,total:1,language:"FR"}));
 const english=renderToStaticMarkup(createElement(page.AdminPlatformOrganizationLookup,{lookup:exactLookup,total:1,language:"EN"}));
 assert.match(french,/>1 résultat dans le registre</);
 assert.match(english,/>1 result in the register</);
});
