import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { resolveAdminContext } from "../../src/lib/admin/adminContext.ts";
import { literalOrganizationSearchPattern,parsePlatformOrganizationLookup } from "../../src/lib/admin/platformOrganizationLookup.ts";
import { adminOrganizationPaginationSearch } from "../../src/components/admin/adminOrganizationsWorkspace.ts";
import { adminServerPageHref } from "../../src/lib/admin/adminUsersWorkspace.ts";
import { readAdminModel } from "../../src/lib/server/admin/readModelCore.ts";

const record={id:"a1111111-1111-4111-8111-111111111111",name:"Nexa (100%)+",slug:"nexa-demo",type:"company",created_at:"2026-11-14T12:34:56Z"};
const platform=resolveAdminContext({scope:"platform",actorId:"fixture-founder",founder:true,tenant:null,membership:null,entitled:true,entitlements:[]});
const tenant=resolveAdminContext({scope:"tenant",actorId:"fixture-founder",founder:true,
 tenant:{id:record.id,name:record.name,reference:record.slug},membership:null,entitled:true,entitlements:[]});
const recordPath="/platform/admin/organizations";

function fixture(response:unknown=[record], range="50-50/51",status=206){
 const requests:URL[]=[];
 const database=createClient("https://platform-fixture.example.invalid","public-fixture-key",{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
  global:{fetch:async(input)=>{
   const url=new URL(input instanceof Request?input.url:input.toString());
   if(url.pathname.endsWith("/rpc/p6_admin_platform_organization_registry"))return Response.json({
    code:"PGRST202",message:"Missing p6_admin_platform_organization_registry",
   },{status:404});
   requests.push(url);
   return Response.json(response,{status,headers:{"Content-Range":range}});
  }},
 }) as unknown as Parameters<typeof readAdminModel>[0];
 return {database,requests};
}

test("search criteria are canonical, reject duplicate parameters and escape matching syntax",()=>{
 assert.deepEqual(parsePlatformOrganizationLookup(undefined,undefined),{state:"none"});
 assert.deepEqual(parsePlatformOrganizationLookup("  ","name"),{state:"none"});
 assert.deepEqual(parsePlatformOrganizationLookup(record.id.toUpperCase(),"reference"),{state:"search",field:"reference",value:record.id});
 for(const [text,field] of [
  [["one","two"],"name"],["Nexa",["name","slug"]],["Nexa","billing"],["nexa","reference"],["x\n","name"],["x".repeat(121),"name"],
 ])assert.deepEqual(parsePlatformOrganizationLookup(text,field),{state:"invalid"});
 const escaped=literalOrganizationSearchPattern("Nexa (100%)+_*");
 assert.equal(escaped,String.raw`Nexa \(100%\)\+_\*`);
 assert.match("Synthetic Nexa (100%)+_* work",new RegExp(escaped,"i"));
 assert.doesNotMatch("Nexa 100% workaround",new RegExp(escaped,"i"));
});

test("the actual SDK filters the authorized server register before counting and paginating",async()=>{
 const {database,requests}=fixture();
 const read=await readAdminModel(database,platform,"organizations",1,parsePlatformOrganizationLookup(record.name,"name"));
 assert.equal(requests.length,1);
 const [url]=requests;
 assert.equal(url.pathname,"/rest/v1/organizations");
 assert.equal(url.searchParams.get("select"),"id,name,slug,type,created_at");
 assert.equal(url.searchParams.get("name"),"imatch."+literalOrganizationSearchPattern(record.name));
 assert.equal(url.searchParams.get("order"),"id.asc");
 assert.equal(url.searchParams.get("offset"),"50");
 assert.equal(url.searchParams.get("limit"),"50");
 assert.deepEqual(read.rows,[{...record,organization:record.name}]);
 assert.equal(read.total,51);
 assert.equal(read.limited,true);
});

test("exact UUID and slug use distinct filters, and tenant or invalid criteria never reach the register",async()=>{
 const {database,requests}=fixture([record],"0-0/1",200);
 const exact=parsePlatformOrganizationLookup(record.id,"reference");
 await assert.rejects(readAdminModel(database,tenant,"organizations",0,exact),/ROLE_DENIED/);
 assert.equal(requests.length,0);
 const invalid=await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup(["duplicate"],"name"));
 assert.deepEqual(invalid.rows,[]);
 assert.equal(requests.length,0);
 const exactResult=await readAdminModel(database,platform,"organizations",0,exact);
 assert.equal(exactResult.total,1);
 assert.equal(requests[0].searchParams.get("id"),`eq.${record.id}`);
 await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup("nexa-","slug"));
 assert.equal(requests[1].searchParams.get("slug"),"imatch.nexa-");
});

test("failed search remains distinguishable from a successful empty result without a page fallback",async()=>{
 const first=fixture({message:"fixture failure"},"*",500);
 const search=parsePlatformOrganizationLookup("zzz","name");
 const blocked=await readAdminModel(first.database,platform,"organizations",0,search);
 assert.ok(blocked.unavailable);
 assert.deepEqual(blocked.rows,[]);
 assert.equal(first.requests.length,1);
 const second=fixture([],"*/0",200);
 const empty=await readAdminModel(second.database,platform,"organizations",0,search);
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
 const {database,requests}=fixture([foreign],"0-0/1",200);
 const result=await readAdminModel(database,platform,"organizations",0,parsePlatformOrganizationLookup(record.id,"reference"));
 assert.equal(requests.length,1);
 assert.ok(result.unavailable);
 assert.deepEqual(result.rows,[]);
 assert.equal(result.total,0);
});

test("the administrative registry calls the new RPC before legacy membership RLS, transmitting literal exact filters",async()=>{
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
  p_offset:0,p_field:"reference",p_query:record.id,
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
