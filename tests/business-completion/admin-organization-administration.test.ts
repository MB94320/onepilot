import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as contextModule from "../../src/lib/admin/adminContext.ts";
import {organizationAdministrationReceipt} from "../../src/lib/admin/adminOrganizationAdministration.ts";
import {organizationContractId} from "../../src/lib/admin/adminOrganizationContract.ts";

const organization="7c6d9571-76da-45e1-a5e4-0ec651404afd";
const other="d3600000-0000-4000-8003-000000000000";
const platform:contextModule.AdminContext={scope:"platform",activeTenantId:null,tenantName:null,tenantReference:null,
 actorId:"founder",actorPlatformRole:"platform_superadmin",actorTenantMembership:null,authoritySource:"platform_superadmin",
 permissions:["ADMIN"],entitlements:[],entitlementPlanVersionId:null};
const tenant:contextModule.AdminContext={...platform,scope:"tenant",activeTenantId:organization,authoritySource:"tenant_admin",
 actorTenantMembership:{organization_id:organization,role:"admin",status:"active"}};

const handlerCode=ts.transpileModule(readFileSync("src/app/api/platform/admin/organization-administration/route.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS},
}).outputText;

function mount(options:{context?:contextModule.AdminContext|Error;platformDenied?:boolean;simulation?:boolean;aal?:string}={}){
 const calls:Array<[string,string|undefined]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "next/server":{NextResponse:Response},
  "@/lib/admin/adminContext":contextModule,
  "@/lib/admin/adminOrganizationContract":{organizationContractId},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"p6-role-simulation"},
  "@/lib/server/admin/context":{getAdminContext:async(scope:string,reference?:string)=>{
   calls.push([scope,reference]);
   if(scope==="platform"){
    if(options.platformDenied)throw new contextModule.AdminDenied("ROLE_DENIED");
    return platform;
   }
   if(options.context instanceof Error)throw options.context;
   return options.context??tenant;
  }},
  "@/lib/supabase/server":{createClient:async()=>({auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}}})},
 };
 const handler={} as {GET(request:Request):Promise<Response>};
 new Function("require","exports",handlerCode)((name:string)=>modules[name],handler);
 return {calls,read:(query=`organization=${organization}`,headers?:HeadersInit)=>handler.GET(new Request(`https://p6one.test/api/platform/admin/organization-administration?${query}`,{headers}))};
}

test("the route checks the platform then the exact tenant and returns only the verified role",async()=>{
 const run=mount();
 const response=await run.read();
 assert.deepEqual(run.calls,[["platform",undefined],["tenant",organization]]);
 assert.equal(response.status,200);
 assert.equal(response.headers.get("Cache-Control"),"private, no-store");
 assert.deepEqual(await response.json(),{organization_id:organization,state:"available",role:"tenant_admin"});
 const owner=await mount({context:{...tenant,authoritySource:"tenant_owner",
  actorTenantMembership:{organization_id:organization,role:"owner",status:"active"}}}).read();
 assert.deepEqual(await owner.json(),{organization_id:organization,state:"available",role:"tenant_owner"});
});

test("another tenant, another actor, an expired membership and platform fallback give no access link",async()=>{
 for(const context of [
  {...tenant,activeTenantId:other},
  {...tenant,actorId:"another_actor"},
  {...tenant,authoritySource:"platform_superadmin"},
  {...tenant,actorTenantMembership:{organization_id:other,role:"admin",status:"active"}},
  {...tenant,actorTenantMembership:{organization_id:organization,role:"admin",status:"active",ends_at:"2020-01-01T00:00:00Z"}},
  new contextModule.AdminDenied("TENANT_DENIED"),
 ] as const){
  const response=await mount({context}).read();
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{organization_id:organization,state:"membership_required"});
 }
 const unavailable=await mount({context:new Error("SOURCE_OF_TRUTH_UNAVAILABLE")}).read();
 assert.equal(unavailable.status,503);
});

test("AAL1, role simulation, cross-origin and invalid targets cannot trigger a tenant authority check",async()=>{
 const low=mount({aal:"aal1"});
 assert.equal((await low.read()).status,403);
 assert.deepEqual(low.calls,[["platform",undefined]]);
 for(const options of [{platformDenied:true},{simulation:true}]){
  const run=mount(options);
  assert.equal((await run.read()).status,403);
  assert.ok(run.calls.every(([scope])=>scope!=="tenant"));
 }
 const cross=mount();
 assert.equal((await cross.read(undefined,{"sec-fetch-site":"cross-site"})).status,403);
 assert.equal(cross.calls.length,0);
 assert.equal((await mount().read(`organization=${organization}&organization=${other}`)).status,400);
});

test("a delayed receipt for another organization or an unsupported role cannot enable the panel links",()=>{
 assert.equal(organizationAdministrationReceipt({organization_id:other,state:"available",role:"tenant_owner"},organization),null);
 assert.equal(organizationAdministrationReceipt({organization_id:organization,state:"available",role:"platform_superadmin"},organization),null);
 assert.deepEqual(organizationAdministrationReceipt({organization_id:organization,state:"membership_required",role:"tenant_admin"},organization),
  {organization_id:organization,state:"membership_required"});
});
