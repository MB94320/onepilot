import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import * as claim from "../../src/lib/admin/adminInvitationClaim.ts";
import * as requestSecurity from "../../src/lib/business/requestSecurity.ts";

const request = {
 id:"10000000-0000-4000-8000-000000000001",
 ownerId:"10000000-0000-4000-8000-000000000002",
 name:"QA Synthetic Company",slug:"qa-company",reason:"Synthetic provisioning proof",
};
const project = {id:request.id,ownerId:request.ownerId,name:request.name,slug:request.slug};

function compile(path: string, imports: Record<string, unknown>) {
 const {outputText} = ts.transpileModule(readFileSync(path,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS},
 });
 const result = {};
 const load = createRequire(import.meta.url);
 new Function("require","exports",outputText)((path: string)=>imports[path]??load(path),result);
 return result;
}

const contract = compile("src/lib/admin/adminPlatformOrganizationCreate.ts",{"./adminInvitationClaim":claim});
class AdminDenied extends Error {
 readonly code: string;
 readonly status: number;
 constructor(code: string,status: number) {
  super(code);
  this.code = code;
  this.status = status;
 }
}

function mount({aal2 = true, simulated = false, platform = true, response = {data:project,error:null} as {
 data?:unknown;error?:{message:string;code?:string}|null;
 }} = {}) {
 const calls: unknown[] = [];
 const route = compile("src/app/api/platform/admin/organizations/create/route.ts",{
  "next/headers":{cookies:async()=>({has:()=>simulated})},
  "next/server":{NextResponse:Response},
  "@/lib/admin/adminContext":{AdminDenied,requireAdminSection:()=>{
   if(!platform)throw new AdminDenied("FORBIDDEN",403);
  }},
  "@/lib/admin/adminPlatformOrganizationCreate":contract,
  "@/lib/business/requestSecurity":requestSecurity,
  "@/lib/server/admin/context":{getAdminContext:async()=>({authoritySource:"platform_superadmin",activeTenantId:null})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"fixture-simulation"},
  "@/lib/supabase/server":{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal2?"aal2":"aal1"}})}},
   rpc:async (...args: unknown[])=>{calls.push(args);return response;},
  })},
 }) as {POST(request:Request):Promise<Response>};
 return {calls,post(input:unknown = request,origin="https://p6one.test"){
  return route.POST(new Request("https://p6one.test/api/platform/admin/organizations/create",{
   method:"POST",headers:{origin,"sec-fetch-site":"same-origin"},body:JSON.stringify(input),
  }));
 }};
}

test("the mounted creation route sends the exact bounded command and returns only the verified registry reference",async()=>{
 const route=mount();
 const response=await route.post({...request,name:"  QA Synthetic Company  "});
 assert.equal(response.status,200);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.deepEqual(await response.json(),{id:request.id,name:request.name,slug:request.slug});
 assert.deepEqual(route.calls,[["p6_admin_create_organization",{
  p_organization:request.id,p_name:request.name,p_slug:request.slug,p_owner:request.ownerId,p_reason:request.reason,
 }]]);
});

test("origin, simulation, platform authority, AAL2, and synthetic input are checked before the mutation",async()=>{
 for(const route of [mount({aal2:false}),mount({simulated:true}),mount({platform:false})]){
  assert.equal((await route.post()).status,403);
  assert.deepEqual(route.calls,[]);
 }
 const route=mount();
 assert.equal((await route.post(request,"https://other.example.test")).status,403);
 for(const slug of ["login","platform","api","bad--slug","uppercase-Slug"]){
  assert.equal((await route.post({...request,slug})).status,400);
 }
 assert.equal((await route.post({...request,role:"admin"})).status,400);
 assert.deepEqual(route.calls,[]);
});

test("an ordinary identifier is submitted through the same bounded provisioning RPC",async()=>{
 const slug="atelier-synthetique";
 const route=mount({response:{data:{...project,slug},error:null}});
 const response=await route.post({...request,slug});
 assert.equal(response.status,200);
 assert.equal((await response.json()).slug,slug);
 assert.equal(route.calls.length,1);
});

test("missing RPC, mismatched receipt and unique collision are not presented as success",async()=>{
 for(const [response,status] of [
  [{error:{code:"PGRST202",message:"missing RPC"}},503],
  [{data:{...project,ownerId:request.id}},503],
  [{error:{code:"23505",message:"ORGANIZATION_CONFLICT"}},409],
  [{error:{code:"42501",message:"OWNER_NOT_ELIGIBLE"}},403],
 ] as const){
  assert.equal((await mount({response}).post()).status,status);
 }
});

test("the existing organizations registry opens the protected form and the form preserves its request ID while retrying",()=>{
 const registry=readFileSync("src/components/admin/AdminPlatformOrganizationLookup.tsx","utf8");
 const page=readFileSync("src/app/platform/admin/organizations/create/page.tsx","utf8");
 const form=readFileSync("src/components/admin/AdminPlatformOrganizationCreate.tsx","utf8");
 assert.match(registry,/href="\/platform\/admin\/organizations\/create"/);
 assert.match(page,/requireAdminSection\(context,"organizations"\)/);
 assert.match(form,/requestRef\.current\?\.key !== key/);
 assert.match(form,/org_field=reference&org_query=/);
 assert.match(form,/if \(pending\.current \|\| !verified \|\| created\) return/);
});

test("an interrupted creation recovers only its exact normalized request ID from the same browser session",async()=>{
 const recovery=contract as unknown as {
  parsePlatformOrganizationCreate(input:unknown):typeof request|null;
  platformOrganizationCreationFingerprint(input:typeof request):Promise<string>;
  parsePlatformOrganizationCreationReference(raw:string|null):{id:string;fingerprint:string}|null;
  platformOrganizationCreationId(input:typeof request,fingerprint:string|null,saved:{id:string;fingerprint:string}|null):string;
 };
 const fingerprint=await recovery.platformOrganizationCreationFingerprint(request);
 const record=JSON.stringify({id:request.id,fingerprint});
 assert.doesNotMatch(record,/QA Synthetic Company|qa-company|Synthetic provisioning proof|10000000-0000-4000-8000-000000000002/);
 const previous=recovery.parsePlatformOrganizationCreationReference(record);
 const input=recovery.parsePlatformOrganizationCreate({...request,id:request.ownerId,name:` ${request.name} `});
 assert.ok(input);
 assert.equal(await recovery.platformOrganizationCreationFingerprint(input),fingerprint);
 assert.equal(recovery.platformOrganizationCreationId(input,fingerprint,previous),request.id);
 for(const change of [{name:"QA Another Company"},{slug:"qa-different-company"},{ownerId:request.id},{reason:"Different provisioning proof"}]){
  const different:typeof request={...input,...change};
  const differentFingerprint=await recovery.platformOrganizationCreationFingerprint(different);
  assert.notEqual(differentFingerprint,fingerprint);
  assert.equal(recovery.platformOrganizationCreationId(different,differentFingerprint,previous),input.id);
 }
 assert.equal(recovery.platformOrganizationCreationId(input,null,previous),input.id);
 assert.equal(recovery.parsePlatformOrganizationCreationReference('{"id":"../../admin","fingerprint":"bad"}'),null);
});

test("top-level app and public paths stay reserved in the application and provisioning SQL",()=>{
 const reservedFromApp=readdirSync("src/app",{withFileTypes:true})
  .filter(entry=>entry.isDirectory()&&!entry.name.startsWith("[")&&!entry.name.startsWith("(")).map(entry=>entry.name);
 const reservedFromPublic=readdirSync("public",{withFileTypes:true})
  .filter(entry=>entry.isDirectory()).map(entry=>entry.name);
 const sql=readFileSync("docs/p6one-v18/candidates/admin-platform-company-slug.sql","utf8");
 const parser=contract as {parsePlatformOrganizationCreate(input:unknown):unknown};
 for(const slug of [...reservedFromApp,...reservedFromPublic]){
  assert.equal(parser.parsePlatformOrganizationCreate({...request,slug}),null,slug);
  assert.match(sql,new RegExp("'"+slug+"'"));
 }
});
