import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import * as contract from "../../src/lib/admin/adminOrganizationContract.ts";
import * as registry from "../../src/lib/admin/platformOrganizationLookup.ts";
import * as licence from "../../src/lib/subscription/manualDemoLicence.ts";
import {createRequire} from "node:module";
import ts from "typescript";
const {projectOrganizationContract}=contract;

const org="20000000-0000-4000-8000-000000000001";
const subscription="20000000-0000-4000-8000-000000000002";
const start="2026-12-01T10:00:00.000Z";
const row={id:subscription,organization_id:org,is_current:true,status:"active",billing_cycle:"manual",
 starts_at:start,renews_at:null,ends_at:null,cancel_at_period_end:false,plan_version_id:"plan-2",
 platform_plan_versions:{id:"plan-2",version:2,platform_plans:{name:"P6ONE Demo"}},
 provider_customer_id:"private",entitlements:"out of scope",
};

test("licence navigation preserves only the exact authorized company through reload and fails closed on bad references",()=>{
 const allowed=[{id:subscription,name:"Other"},{id:org,name:"Exact"}];
 const url=new URL(`https://demo.p6one.com/platform/admin/subscriptions?${new URLSearchParams({[contract.organizationLicenceContextKey]:org})}`);
 const context=contract.organizationLicenceContext(new URL(url.href).searchParams.getAll(contract.organizationLicenceContextKey));
 assert.deepEqual(contract.organizationLicenceTargets(allowed,context),[allowed[1]]);
 assert.deepEqual(contract.organizationLicenceTargets([allowed[0]],context),[]);
 assert.deepEqual(contract.organizationLicenceTargets(allowed,contract.organizationLicenceContext([org,subscription])),[]);
 assert.deepEqual(contract.organizationLicenceTargets(allowed,contract.organizationLicenceContext(["wrong"])),[]);
 assert.deepEqual(contract.organizationLicenceTargets(allowed,contract.organizationLicenceContext([])),allowed);
 const company=readFileSync("src/components/admin/AdminOrganizationContract.tsx","utf8");
 const operations=readFileSync("src/components/admin/AdminSaasControlPlane.tsx","utf8");
 const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 assert.match(company,/organizationContractLicenceHref\(source,organization,registerHref\)/);
 const register="/platform/admin/subscriptions";
 assert.equal(contract.organizationContractLicenceHref({state:"empty",organization_id:org,can_manage_licence:true},org,register),
  register+"?"+new URLSearchParams({[contract.organizationLicenceContextKey]:org}));
 assert.equal(contract.organizationContractLicenceHref({state:"empty",organization_id:org},org,register),null);
 assert.equal(contract.organizationContractLicenceHref({state:"empty",organization_id:subscription,can_manage_licence:true},org,register),null);
 assert.match(workspace,/licenceContext=\{organizationLicenceContext\(search.getAll\(organizationLicenceContextKey\)\)\}/);
 assert.match(operations,/disabled=\{licenceContext.state!=="all"\}/);
 assert.match(operations,/row.organization_id===licenceContext.id/);
});

test("platform organization detail projects only current contract metadata",()=>{
 assert.deepEqual(projectOrganizationContract([row],org),{state:"available",contract:{
  status:"active",cycle:"manual",start,renewal:null,end:null,ending:false,plan:{name:"P6ONE Demo",version:2},
 }});
 assert.deepEqual(projectOrganizationContract([],org),{state:"empty"});
 assert.equal(projectOrganizationContract([row,row],org),null);
 assert.equal(projectOrganizationContract([{...row,organization_id:subscription}],org),null);
 assert.equal(projectOrganizationContract([{...row,is_current:false}],org),null);
 assert.equal(projectOrganizationContract([{...row,status:"unknown"}],org),null);
 assert.deepEqual(projectOrganizationContract([{...row,plan_version_id:"mismatch"}],org),{state:"available",contract:{
  status:"active",cycle:"manual",start,renewal:null,end:null,ending:false,plan:null,
 }});
});

test("platform organization projection has an exact gate and does not enter the tenant",()=>{
 const source=readFileSync("src/app/api/platform/admin/organization-contract/route.ts","utf8");
 assert.match(source,/getAdminContext\("platform"\)/);
 assert.match(source,/context\.authoritySource!=="platform_superadmin"/);
 assert.match(source,/assurance\.data\?\.currentLevel!=="aal2"/);
 assert.match(source,/ROLE_SIMULATION_COOKIE/);
 assert.match(source,/\.eq\("organization_id",organization\)\.eq\("is_current",true\)\.limit\(2\)/);
 assert.doesNotMatch(source,/service_role|createAdminClient|\.insert\(|\.update\(/);
 assert.match(source,/parsePlatformOrganizationRegistryPage\(registry\.data,0,\{state:"search",field:"reference",value:organization\}\)/);
 assert.match(source,/\.from\("platform_subscriptions"\)/);
});

const foreignOrg="20000000-0000-4000-8000-000000000003";
const registryReceipt={scope:"platform",total:1,offset:0,limit:50,rows:[
 {id:org,name:"QA Company",slug:"qa-company",type:"company",created_at:start},
]};

class AdminDenied extends Error {readonly status=403;}
const routeSource=ts.transpileModule(readFileSync("src/app/api/platform/admin/organization-contract/route.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS},
}).outputText;
function mountContract({identity=null,registryData=registryReceipt,subscriptions=[row],aal2=true,simulated=false,demo=false,
 assignment=[],lifecycle=[],capabilityError=false}:{
 identity?:{id:string}|null;registryData?:unknown;subscriptions?:unknown;aal2?:boolean;simulated?:boolean;
 demo?:boolean;assignment?:unknown;lifecycle?:unknown;capabilityError?:boolean;
 }={}){
 const calls:unknown[]=[];
 const db={
  auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal2?"aal2":"aal1"}})}},
  from:(table:string)=>{
   calls.push(table);
   if(table==="organizations"){
    return {select:()=>({eq:()=>({maybeSingle:async()=>({error:null,data:identity})})})};
   }
   assert.equal(table,"platform_subscriptions");
   const query={
    select:(fields:string)=>{calls.push(["select",fields]);return query;},
    eq:(column:string,value:unknown)=>{calls.push(["eq",column,value]);return query;},
    limit:async(count:number)=>{calls.push(["limit",count]);return {error:null,data:subscriptions};},
   };
   return query;
  },
  rpc:async(name:string,args:unknown)=>{
   calls.push([name,args]);
   if(name==="p6_admin_manual_subscription_targets"||name==="p6_admin_manual_subscription_lifecycle_targets"){
    if(capabilityError)throw new Error("unavailable commercial source");
    return {error:null,data:name==="p6_admin_manual_subscription_targets"?assignment:lifecycle};
   }
   assert.equal(name,"p6_admin_platform_organization_registry");
   return {error:null,data:registryData};
  },
 };
 const imports:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>simulated})},
  "next/server":{NextResponse:Response},
  "@/lib/admin/adminContext":{AdminDenied,requireAdminSection:()=>null},
  "@/lib/admin/adminOrganizationContract":contract,
  "@/lib/admin/platformOrganizationLookup":registry,
  "@/lib/server/admin/context":{getAdminContext:async()=>({scope:"platform",activeTenantId:null,authoritySource:"platform_superadmin"})},
  "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"fixture-simulation"},
  "@/lib/subscription/manualDemoLicence":{...licence,manualDemoLicenceEnvironment:()=>demo},
  "@/lib/supabase/server":{createClient:async()=>db},
 };
 const port=createRequire(import.meta.url);
 const handlers={} as {GET(request:Request):Promise<Response>};
 new Function("require","exports",routeSource)((path:string)=>imports[path]??port(path),handlers);
 return {calls,get:()=>handlers.GET(new Request("https://p6one.test/api/platform/admin/organization-contract?organization="+org))};
}

test("actual contract route recovers the non-member registry identity and reads only that current contract",async()=>{
 const mounted=mountContract();
 const response=await mounted.get();
 assert.equal(response.status,200);
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.deepEqual(await response.json(),{organization_id:org,...projectOrganizationContract([row],org),can_manage_licence:false});
 assert.deepEqual(mounted.calls.slice(0,3),["organizations",["p6_admin_platform_organization_registry",{
  p_offset:0,p_field:"reference",p_query:org,
 }],"platform_subscriptions"]);
 assert.deepEqual(mounted.calls.slice(-3),[["eq","organization_id",org],["eq","is_current",true],["limit",2]]);

 const legacy=mountContract({identity:{id:org}});
 assert.equal((await legacy.get()).status,200);
 assert.deepEqual(legacy.calls.slice(0,2),["organizations","platform_subscriptions"]);
 const empty=mountContract({subscriptions:[]});
 assert.deepEqual(await (await empty.get()).json(),{organization_id:org,state:"empty",can_manage_licence:false});
 const contaminated=mountContract({subscriptions:[{...row,organization_id:foreignOrg}]});
 assert.equal((await contaminated.get()).status,503);
});

test("the company sheet exposes the pinned licence command only when an existing canonical target matches",async()=>{
 const offered=mountContract({demo:true,subscriptions:[],assignment:[org]});
 assert.deepEqual(await (await offered.get()).json(),{organization_id:org,state:"empty",can_manage_licence:true});
 assert.deepEqual(offered.calls.at(-1),["p6_admin_manual_subscription_targets",undefined]);
 assert.ok(!offered.calls.some(call=>Array.isArray(call)&&call[0]==="p6_admin_manual_subscription_lifecycle_targets"));
 const active=mountContract({demo:true,assignment:[foreignOrg],lifecycle:[subscription]});
 assert.deepEqual(await (await active.get()).json(),{organization_id:org,...projectOrganizationContract([row],org),can_manage_licence:true});
 assert.deepEqual(active.calls.slice(-2),[["p6_admin_manual_subscription_targets",undefined],["p6_admin_manual_subscription_lifecycle_targets",undefined]]);
 for(const noAuthority of [
  mountContract({demo:true,assignment:[foreignOrg],lifecycle:[org]}),
  mountContract({demo:true,assignment:[org,10],lifecycle:[subscription,10]}),
  mountContract({demo:true,assignment:[org],capabilityError:true}),
  mountContract({demo:true,lifecycle:[subscription],subscriptions:[{...row,status:"cancelled"}]}),
  mountContract({assignment:[org],lifecycle:[subscription]}),
 ]){
  const response=await noAuthority.get();
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.organization_id,org);
  assert.equal(result.state,"available");
  assert.equal(result.can_manage_licence,false);
 }
});

test("actual contract route denies AAL1, simulation and identities absent from the authorized registry before contract access",async()=>{
 for(const denied of [mountContract({aal2:false}),mountContract({simulated:true})]){
  assert.equal((await denied.get()).status,403);
  assert.deepEqual(denied.calls,[]);
 }
 const absent=mountContract({registryData:{...registryReceipt,rows:[],total:0}});
 assert.equal((await absent.get()).status,404);
 assert.equal(absent.calls.length,2);
 const malformed=mountContract({registryData:{...registryReceipt,rows:[{...registryReceipt.rows[0],id:foreignOrg}]}});
 assert.equal((await malformed.get()).status,503);
 assert.equal(malformed.calls.length,2);
});
