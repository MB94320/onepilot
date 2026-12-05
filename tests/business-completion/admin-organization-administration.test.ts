import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import * as contextModule from "../../src/lib/admin/adminContext.ts";
import {organizationAdministrationReceipt} from "../../src/lib/admin/adminOrganizationAdministration.ts";
import {organizationContractId} from "../../src/lib/admin/adminOrganizationContract.ts";
import * as invitationClaim from "../../src/lib/admin/adminInvitationClaim.ts";
import * as exportAuthorization from "../../src/lib/p6-ui/exportAuthorization.ts";
import type * as membersModule from "../../src/lib/admin/adminPlatformOrganizationMembers.ts";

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
const projectionCode=ts.transpileModule(readFileSync("src/lib/admin/adminPlatformOrganizationMembers.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS},
}).outputText;
const projection={} as typeof membersModule;
const projectionDependencies=(name:string)=>name==="./adminInvitationClaim"?invitationClaim:
 name==="../p6-ui/exportAuthorization"?exportAuthorization:undefined;
new Function("require","exports",projectionCode)(projectionDependencies,projection);
const {platformOrganizationMembersPage}=projection;

function mount(options:{context?:contextModule.AdminContext|Error;platformDenied?:boolean;simulation?:boolean;aal?:string;
 rpcResult?:{data?:unknown;error?:{code:string}}}={}){
 const calls:Array<[string,string|undefined]>=[];
 const rpcCalls:Array<[string,unknown]>=[];
 const modules:Record<string,unknown>={
  "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
  "next/server":{NextResponse:Response},
  "@/lib/admin/adminContext":contextModule,
  "@/lib/admin/adminOrganizationContract":{organizationContractId},
  "@/lib/admin/adminPlatformOrganizationMembers":projection,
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
  "@/lib/supabase/server":{createClient:async()=>({auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}},
   rpc:async(name:string,args:unknown)=>{rpcCalls.push([name,args]);return options.rpcResult??{};}})},
 };
 const handler={} as {GET(request:Request):Promise<Response>};
 new Function("require","exports",handlerCode)((name:string)=>modules[name],handler);
 return {calls,rpcCalls,read:(query=`organization=${organization}`,headers?:HeadersInit)=>handler.GET(new Request(`https://p6one.test/api/platform/admin/organization-administration?${query}`,{headers}))};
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

test("the administrative members branch uses only the bounded projection and strips unrelated data",async()=>{
 const query=`organization=${organization}&view=members`;
 const member={user_id:other,role:"owner",state:"active",ends_at:null};
 const mountView=mount({context:new Error("No tenant membership"),rpcResult:{data:{organization_id:organization,
  members:[{...member,email:"omitted@example.test",mfa:true}],next_after:null}}});
 const response=await mountView.read(query);
 assert.deepEqual(mountView.calls,[["platform",undefined]]);
 assert.deepEqual(mountView.rpcCalls,[["p6_admin_platform_organization_members",{p_organization:organization,p_after:null}]]);
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{organization_id:organization,members:[member],next_after:null});
 for(const [code,status] of [["42501",403],["P0002",404],["PGRST202",503]] as const)
  assert.equal((await mount({rpcResult:{error:{code}}}).read(query)).status,status);
 for(const options of [{aal:"aal1"},{platformDenied:true},{simulation:true}]){
  const denied=mount(options);
  assert.equal((await denied.read(query)).status,403);
  assert.deepEqual(denied.rpcCalls,[]);
 }
 assert.equal((await mount().read(query,{"sec-fetch-site":"same-site"})).status,403);
 assert.equal((await mount().read(`${query}&after=wrong`)).status,400);
 assert.equal((await mount().read(`${query}&view=members`)).status,400);
 assert.equal((await mount({rpcResult:{data:{organization_id:other,members:[],next_after:null}}}).read(query)).status,503);
 assert.equal(platformOrganizationMembersPage({organization_id:organization,members:[member],next_after:other},organization,null),null);
 assert.equal(platformOrganizationMembersPage({organization_id:organization,members:[member],next_after:null},organization,other),null);
});

test("the Super Admin can find one exact member without entering tenant context or publishing adjacent accounts",async()=>{
 const user="20000000-0000-4000-8000-000000000000";
 const cursor="20000000-0000-4000-7fff-ffffffffffff";
 const member={user_id:user,role:"member",state:"active",ends_at:null,can_manage_administrator:true};
 const adjacent={...member,user_id:"20000000-0000-4000-8000-000000000001"};
 const query=`organization=${organization}&view=members&member=${user}`;
 assert.equal(projection.organizationMemberCursorBefore(user),cursor);
 assert.equal(projection.organizationMemberCursorBefore("00000000-0000-0000-0000-000000000001"),"00000000-0000-0000-0000-000000000000");
 assert.equal(projection.organizationMemberCursorBefore("00000000-0000-0000-0000-000000000000"),null);
 assert.equal(projection.organizationMemberCursorBefore("FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF"),"ffffffff-ffff-ffff-ffff-fffffffffffe");
 const included=mount({context:new Error("No business membership"),rpcResult:{data:{organization_id:organization,
  members:[{...member,email:"redacted@example.test"},adjacent],next_after:null}}});
 const found=await included.read(query);
 assert.equal(found.status,200);
 assert.equal(found.headers.get("Cache-Control"),"private, no-store");
 assert.deepEqual(included.calls,[["platform",undefined]]);
 assert.deepEqual(included.rpcCalls,[["p6_admin_platform_organization_members",{p_organization:organization,p_after:cursor}]]);
 const reply=await found.json();
 assert.deepEqual(reply,{organization_id:organization,lookup_user_id:user,members:[member],next_after:null});
 assert.deepEqual(platformOrganizationMembersPage(reply,organization,null,user)?.members,[member]);
 assert.equal(platformOrganizationMembersPage(reply,organization,null,other),null);
 assert.equal(platformOrganizationMembersPage({...reply,members:[adjacent]},organization,null,user),null);
 const absent=await mount({rpcResult:{data:{organization_id:organization,members:[adjacent],next_after:null}}}).read(query);
 assert.deepEqual(await absent.json(),{organization_id:organization,lookup_user_id:user,members:[],next_after:null});
 const stale=mount({rpcResult:{data:{organization_id:other,members:[member],next_after:null}}});
 assert.equal((await stale.read(query)).status,503);
 const differentCompany=mount({rpcResult:{error:{code:"P0002"}}});
 assert.equal((await differentCompany.read(query.replace(organization,other))).status,404);
 assert.deepEqual(differentCompany.rpcCalls,[["p6_admin_platform_organization_members",{p_organization:other,p_after:cursor}]]);
 for(const [run,request,status] of [
  [mount({aal:"aal1"}),query,403],[mount({platformDenied:true}),query,403],
  [mount(),`${query}&after=${cursor}`,400],[mount(),`${query}&member=${other}`,400],
  [mount(),query.replace("&view=members",""),400],[mount(),query.replace(user,"broken"),400],
 ] as const){
  assert.equal((await run.read(request)).status,status);
  assert.deepEqual(run.rpcCalls,[]);
 }
});

test("members restitution revalidates the exact page or search and fails closed on changed READ or display data",async()=>{
 const user="20000000-0000-4000-8000-000000000001";
 const row={user_id:user,role:"member",state:"active" as const,ends_at:null};
 const displayed={organization_id:organization,members:[row],next_after:null};
 const search={after:null,member:user};
 const exact={...displayed,lookup_user_id:user};
 const calls:Array<{path:string;init?:RequestInit}>=[];
 const authorize=projection.authorizePlatformOrganizationMembersRestitution;
 const extended={...row,email:"never exported",can_manage_administrator:true as const,audit_note:"never exported"};
 const response=(body:unknown,status=200)=>((path:string,init?:RequestInit)=>{
  calls.push({path,init});
  return Promise.resolve(Response.json(body,{status}));
 }) as typeof fetch;
 assert.deepEqual(projection.platformOrganizationMembersRestitutionRows({...displayed,members:[extended]}),[row]);
 await authorize(organization,search,displayed,undefined,response({...exact,members:[extended]}));
 assert.equal(calls[0].path,`/api/platform/admin/organization-administration?organization=${organization}&view=members&member=${user}`);
 assert.equal(calls[0].init?.cache,"no-store");
 assert.equal(calls[0].init?.credentials,"same-origin");
 const after="20000000-0000-4000-8000-000000000000";
 await authorize(organization,{after,member:null},displayed,undefined,response(displayed));
 assert.equal(calls[1].path,`/api/platform/admin/organization-administration?organization=${organization}&view=members&after=${after}`);
 const deny={message:exportAuthorization.exportDeniedMessage};
 for(const [body,status] of [
  [{error:"FORBIDDEN"},403],
  [{error:"ORGANIZATION_MEMBERS_UNAVAILABLE"},503],
  [{...exact,organization_id:other},200],
  [{...exact,lookup_user_id:other},200],
  [{...exact,members:[{...row,user_id:other}]},200],
  [{...exact,members:[{...row,role:"admin"}]},200],
  [{...exact,members:[{...row,state:"revoked"}]},200],
  [{...exact,members:[{...row,ends_at:"2027-01-02T03:04:00Z"}]},200],
  [{...exact,members:[]},200],
  [{...exact,next_after:user},200],
 ] as const)await assert.rejects(authorize(organization,search,displayed,undefined,response(body,status)),deny);
 const abort=new AbortController();
 await assert.rejects(authorize(organization,search,displayed,abort.signal,async()=>{
  abort.abort();
  return Response.json(exact);
 }),deny);
});

test("the platform can only promote or demote an active, explicitly eligible numbered membership",async()=>{
 const member={user_id:other,role:"member",state:"active",ends_at:null,can_manage_administrator:true};
 const result=platformOrganizationMembersPage({organization_id:organization,members:[member],next_after:null},organization,null);
 assert.deepEqual(result?.members,[member]);
 for(const change of [{state:"expired"},{role:"owner"},{can_manage_administrator:"true"}]){
  const page=platformOrganizationMembersPage({organization_id:organization,members:[{...member,...change}],next_after:null},organization,null);
  assert.ok(page);
  assert.equal(page.members[0]?.can_manage_administrator,undefined);
 }
 const commandCode=ts.transpileModule(readFileSync("src/lib/server/admin/companyAdministratorActions.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS},
 }).outputText;
 const actor="30000000-0000-4000-8000-000000000001";
 const session="30000000-0000-4000-8000-000000000002";
 const mounted=(options:{aal?:string;simulation?:boolean;demo?:boolean;invalidReceipt?:boolean;
  readFailure?:boolean;readData?:unknown;writeError?:string;lostResponse?:boolean}={})=>{
  const calls:Array<[string,unknown]>=[];
  const modules:Record<string,unknown>={
   "next/headers":{cookies:async()=>({has:()=>Boolean(options.simulation)})},
   "@/lib/admin/adminContext":contextModule,"@/lib/admin/adminPlatformOrganizationMembers":projection,
   "@/lib/auth/ovhDemoDeployment":{isOvhDemoDeployment:()=>options.demo??true},
   "@/lib/server/admin/context":{getAdminContext:async()=>({...platform,actorId:actor})},
   "@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"p6-role-simulation"},
   "@/lib/supabase/server":{createClient:async()=>({auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:options.aal??"aal2"}})}},
    rpc:async(name:string,args:unknown)=>{
     calls.push([name,args]);
     if(name==="p6_admin_platform_organization_members"){
      if(options.readFailure)return {error:{code:"42501"}};
      const command=calls[0]?.[1] as {p_payload:{role:string}};
      return {data:options.readData??{organization_id:organization,members:[{...member,role:command.p_payload.role}],next_after:null}};
     }
     if(options.lostResponse)throw Error("Connection lost after request");
     if(options.writeError)return {error:{code:options.writeError}};
     const command=args as {p_payload:{role:string}};
     return {data:{result:{organization_id:options.invalidReceipt?other:organization,user_id:other,status:"active",role:command.p_payload.role},
      audit_context:{actor,scope:"platform",target_tenant:organization,active_context:null,session_id:session,authority_source:"platform_superadmin"}}};
    }})},
  };
  const action={} as {changeCompanyAdministrator(input:unknown):Promise<unknown>};
  new Function("require","exports",commandCode)((name:string)=>modules[name],action);
  return {action,calls};
 };
 const input={organization,target:other,expectedRole:"member",reason:"Synthetic administrator recipe",role:"owner"};
 const positive=mounted();
 assert.deepEqual(await positive.action.changeCompanyAdministrator(input),{state:"saved",role:"admin"});
 assert.deepEqual(positive.calls,[["p6_admin_command",{p_scope:"platform",p_tenant:organization,p_target:other,
  p_action:"set_membership_role",p_reason:input.reason,p_payload:{role:"admin",expected_role:"member"}}],
  ["p6_admin_platform_organization_members",{p_organization:organization,p_after:projection.organizationMemberCursorBefore(other)}]]);
 const demotion=mounted();
 assert.deepEqual(await demotion.action.changeCompanyAdministrator({...input,expectedRole:"admin"}),{state:"saved",role:"member"});
 for(const options of [{aal:"aal1"},{simulation:true},{demo:false}]){
  const denied=mounted(options);
  assert.deepEqual(await denied.action.changeCompanyAdministrator(input),{state:"denied"});
  assert.deepEqual(denied.calls,[]);
 }
 assert.deepEqual(await positive.action.changeCompanyAdministrator({...input,target:actor}),{state:"denied"});
 for(const options of [{invalidReceipt:true},{lostResponse:true},{writeError:"unexpected"}]){
  const pending=mounted(options);
  assert.deepEqual(await pending.action.changeCompanyAdministrator(input),{state:"verification_pending"});
  assert.deepEqual(pending.calls.map(([name])=>name),["p6_admin_command"]);
 }
 for(const options of [{readFailure:true},...[
  {organization_id:organization,members:[member],next_after:null},
  {organization_id:organization,members:[{...member,role:"admin",state:"suspended"}],next_after:null},
  {organization_id:organization,members:[{...member,role:"admin",user_id:actor}],next_after:null},
  {organization_id:organization,members:[],next_after:null},
  {organization_id:other,members:[{...member,role:"admin"}],next_after:null},
 ].map(readData=>({readData}))]){
  const pending=mounted(options);
  assert.deepEqual(await pending.action.changeCompanyAdministrator(input),{state:"verification_pending"});
  assert.deepEqual(pending.calls.map(([name])=>name),["p6_admin_command","p6_admin_platform_organization_members"]);
 }
 for(const [code,state] of [["42501","denied"],["P0002","conflict"],["22023","conflict"]]){
  const rejected=mounted({writeError:code});
  assert.deepEqual(await rejected.action.changeCompanyAdministrator(input),{state});
  assert.equal(rejected.calls.length,1);
 }
});

test("an ambiguous administrator update blocks repeat writes until the exact membership has been read",async()=>{
 const code=ts.transpileModule(readFileSync("src/components/admin/AdminPlatformOrganizationMembers.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
 }).outputText;
 let hook=0;
 const state:unknown[]=[],writes:unknown[]=[],reads:string[]=[];
 let firstReadback=true;
 const imports:Record<string,unknown>={
  react:{useState:(initial:unknown)=>{
   const slot=hook++;
   if(!(slot in state))state[slot]=initial;
   return [state[slot],(next:unknown)=>{state[slot]=next;}];
  },useRef:(current:unknown)=>({current})},
  "@/components/p6/P6Primitives":{P6Button:"button"},
  "@/components/p6/P6ExportPolicy":{P6ExportPolicyProvider:"section"},
  "@/components/p6/P6FullscreenSurface":{P6FullscreenSurface:"section"},
  "@/components/golden/GoldenPage":{goldenInputClassName:"golden"},
  "@/components/projects/ProjectVisualActions":{default:"visual"},
  "@/components/ui/DataExportMenu":{default:"export"},
  "@/lib/p6-ui/copyData":{p6CopyDataText:()=>""},
  "@/lib/admin/adminPlatformOrganizationMembers":projection,
  "@/lib/admin/adminInvitationClaim":invitationClaim,
  "@/lib/server/admin/companyAdministratorActions":{changeCompanyAdministrator:async(input:unknown)=>{
   writes.push(input);
   return {state:"verification_pending"};
  }},
 };
 const request=async(url:string,options:RequestInit)=>{
  reads.push(url);
  assert.equal(options.cache,"no-store");
  const member=new URL(url,"https://p6one.test").searchParams.get("member");
  if(member&&firstReadback){firstReadback=false;return Response.json({}, {status:503});}
  return Response.json({organization_id:organization,...(member?{lookup_user_id:member}:{}),
   members:[{user_id:other,role:member?"admin":"member",state:"active",ends_at:null,can_manage_administrator:true}],next_after:null});
 };
 type Element={type:string;props:{children?:unknown;onClick?:()=>void;
  onSubmit?:(event:{preventDefault():void;currentTarget:unknown})=>Promise<void>}};
 const view={} as {AdminPlatformOrganizationMembers:(props:{organization:string;language:"EN"})=>Element};
 const port=createRequire(import.meta.url),reason="Synthetic role verification";
 new Function("require","exports","fetch","FormData",code)((name:string)=>imports[name]??port(name),view,request,
  class {get(){return reason;}});
 const nodes=(value:unknown):Element[]=>{
  if(Array.isArray(value))return value.flatMap(nodes);
  if(!value||typeof value!=="object"||!("props" in value))return [];
  const element=value as Element;
  return [element,...nodes(element.props.children)];
 };
 const render=()=>{hook=0;return nodes(view.AdminPlatformOrganizationMembers({organization,language:"EN"}));};
 const button=(label:string)=>render().find(node=>node.type==="button"&&node.props.children===label);
 const click=(label:string)=>{const handler=button(label)?.props.onClick;assert.ok(handler);handler();};
 const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
 click("View test memberships");await flush();
 click("Appoint administrator");
 const commandForm=render().filter(node=>node.type==="form").at(-1);
 assert.ok(commandForm?.props.onSubmit);
 await commandForm.props.onSubmit({preventDefault(){},currentTarget:{}});
 assert.deepEqual(writes,[{organization,target:other,expectedRole:"member",reason}]);
 assert.equal(button("Confirm"),undefined);
 assert.equal(render().some(node=>node.type==="table"),false);
 click("Read the role again");await flush();
 assert.equal(button("Confirm"),undefined);
 click("Read the role again");await flush();
 assert.ok(button("Remove administrator role"));
 assert.equal(button("Read the role again"),undefined);
 assert.equal(writes.length,1);
 const exact=projection.platformOrganizationMembersPath(organization,{after:null,member:other});
 assert.deepEqual(reads,[projection.platformOrganizationMembersPath(organization,{after:null,member:null}),exact,exact]);
});

test("the administrative member lookup preserves the lifecycle revision through API and browser validation",async()=>{
 const member={user_id:other,role:"member",state:"active",ends_at:null,lifecycle_revision:"a".repeat(32)};
 const fixture=mount({rpcResult:{data:{organization_id:organization,members:[member],next_after:null}}});
 const response=await fixture.read(`organization=${organization}&view=members&member=${other}`);
 assert.equal(response.status,200);
 const reply=await response.json();
 assert.deepEqual(platformOrganizationMembersPage(reply,organization,null,other)?.members[0]?.lifecycle,
  {role:"member",revision:member.lifecycle_revision});
 reply.members[0].lifecycle.role="user";
 assert.equal(platformOrganizationMembersPage(reply,organization,null,other)?.members[0]?.lifecycle,undefined);
});
