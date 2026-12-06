import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as contract from "../../src/lib/admin/adminAccessDelegation.ts";
import {parseAdminCommand} from "../../src/lib/admin/adminCommand.ts";
import type * as server from "../../src/lib/server/admin/accessDelegation.ts";
import type {AdminContext} from "../../src/lib/admin/adminContext.ts";

const tenant="a1111111-1111-4111-8111-111111111111";
const other="a2222222-2222-4222-8222-222222222222";
const user="a3333333-3333-4333-8333-333333333333";
const grant="a4444444-4444-4444-8444-444444444444";
const project="a5555555-5555-4555-8555-555555555555";
const option={module_key:"finance",permission_key:"READ",scope_key:"project"};
const start="2026-12-03T08:00:00Z";
const end="2026-12-04T08:00:00Z";
const reason="Délégation de recette synthétique";
const record={...option,id:grant,scope_id:project,organization_id:tenant,user_id:user,starts_at:start,ends_at:end,revoked_at:null};
const context:AdminContext={
 scope:"tenant",activeTenantId:tenant,tenantReference:"asteria",tenantName:"Asteria",
 actorId:other,actorPlatformRole:null,actorTenantMembership:null,authoritySource:"tenant_admin",
 permissions:["READ","ADMIN"],entitlements:[],entitlementPlanVersionId:null,
};

const compiled=ts.transpileModule(readFileSync("src/lib/server/admin/accessDelegation.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS},
}).outputText;
const port={} as typeof server;
new Function("require","exports",compiled)((name:string)=>{
 if(name==="server-only")return {};
 if(name==="@/lib/admin/adminAccessDelegation")return contract;
 throw Error("Unexpected dependency");
},port);

const projectOptions={organization_id:tenant,user_id:user,scope_key:"project",scope_id:project,
 checked_at:start,options:[{...option,max_ends_at:end}]};

function fixture({offers=projectOptions as unknown,offerError=null as {code:string}|null,rpc=record as unknown,
 read={...record,effect:"allow"} as unknown,prior=undefined as unknown,managed=[grant],rows=[{...record,effect:"allow"}] as unknown[],
 canShorten=undefined as unknown,canSuspend=undefined as unknown}={}){
 const calls:Array<{name:string;args:Record<string,unknown>}>=[];
 const db={
  rpc:async(name:string,args:Record<string,unknown>)=>{
   calls.push({name,args});
   if(name==="p6_admin_access_delegation_options_for_object")return {data:offers,error:offerError};
   if(name==="p6_admin_access_delegation_managed")return {data:{organization_id:tenant,user_id:user,grant_ids:managed,rows,can_shorten:canShorten,can_suspend:canSuspend},error:null};
   if(name==="p6_admin_access_delegation_read")return {data:calls.length===1&&prior!==undefined?prior:read,error:null};
   assert.equal(name,"p6_admin_access_delegation");
   return {data:rpc,error:null};
  },
  from:()=>{throw Error("Direct RLS reads are unavailable");},
 } as unknown as Parameters<typeof server.manageAdminAccess>[0];
 return {db,calls};
}

test("delegation capability is bound to the tenant and preserves the empty authorized catalogue",()=>{
 assert.deepEqual(contract.adminAccessDelegationOptions({organization_id:tenant,options:[]},tenant),[]);
 assert.deepEqual(contract.adminAccessDelegationOptions({organization_id:tenant,options:[option]},tenant),[option]);
 assert.equal(contract.adminAccessDelegationOptions({organization_id:other,options:[option]},tenant),null);
 assert.equal(contract.adminAccessDelegationOptions({organization_id:tenant,options:[option,option]},tenant),null);
});

test("suspension and reactivation require consistent exact receipts and preserve the original expiry",async()=>{
 const suspendedAt="2026-12-03T08:30:00Z";
 const suspension={suspended_at:suspendedAt,original_ends_at:end};
 const paused={...record,ends_at:suspendedAt,suspension};
 const pausedRead={...paused,effect:"allow"};
 const restoredRead={...record,effect:"allow"};
 const now=Date.parse("2026-12-03T08:45:00Z");
 assert.equal(contract.canReactivateDelegation(paused,now),true);
 assert.equal(contract.canReactivateDelegation(paused,Date.parse(end)),false);
 assert.equal(contract.canShortenDelegation(paused,now),false);
 assert.equal(contract.adminAccessDelegationRule({...paused,suspension:{...suspension,suspended_at:start}},tenant),null);
 for(const action of ["suspend_access_delegation","reactivate_access_delegation"] as const){
  assert.equal(contract.validAdminAccessDelegationPayload(action,{}),true);
  assert.equal(contract.validAdminAccessDelegationPayload(action,{ends_at:end}),false);
 }
 const suspended=fixture({canSuspend:true,rows:[pausedRead],rpc:paused,read:pausedRead});
 const managed=await port.readManagedAdminAccess(suspended.db,tenant,user);
 assert.ok(managed.ok&&managed.canSuspend&&managed.rules[0].suspension?.original_ends_at===end);
 assert.deepEqual(await port.manageAdminAccess(suspended.db,"suspend_access_delegation",tenant,grant,reason,{},[]),
  {receipt:contract.adminAccessDelegationRule(paused,tenant)});
 const restored=fixture({prior:pausedRead,rpc:record,read:restoredRead});
 assert.deepEqual(await port.manageAdminAccess(restored.db,"reactivate_access_delegation",tenant,grant,reason,{},[]),{receipt:record});
 assert.deepEqual(restored.calls.map(item=>item.name),["p6_admin_access_delegation_read","p6_admin_access_delegation","p6_admin_access_delegation_read"]);
 assert.equal(restored.calls[1].args.p_ends_at,null);
 assert.deepEqual(await port.manageAdminAccess(fixture({prior:pausedRead,rpc:{...record,ends_at:suspendedAt},read:restoredRead}).db,
  "reactivate_access_delegation",tenant,grant,reason,{},[]),{error:"MUTATION_VERIFICATION_PENDING"});
});

test("published order delegation binds the offer and receipt to an exact Commerce READ object and hard expiry",async()=>{
 const order={module_key:"commerce",permission_key:"READ",scope_key:"contract"};
 const expires="2026-12-03T09:00:00Z";
 const offer={organization_id:tenant,user_id:user,scope_key:order.scope_key,scope_id:project,checked_at:start,
  options:[{...order,max_ends_at:expires}]};
 const patch={...order,scope_id:project,starts_at:start,ends_at:expires};
 const receipt={...record,...order,ends_at:expires};
 const eligible=fixture({offers:offer,rpc:receipt,read:{...receipt,effect:"allow"}});
 assert.equal(contract.publishedOrderDelegationObject(`https://qa.example/asteria/commandes-consultation/${project}`,"asteria"),project);
 assert.equal(contract.publishedOrderDelegationObject(`/foreign/commandes-consultation/${project}`,"asteria"),"");
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([option,order],"external"),[order]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",patch),true);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...patch,ends_at:null}),false);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...patch,permission_key:"WRITE"}),false);
 assert.deepEqual(await port.manageAdminAccess(eligible.db,"create_access_delegation",tenant,user,reason,patch,[order]),{receipt});
 assert.deepEqual(eligible.calls[0],{name:"p6_admin_access_delegation_options_for_object",
  args:{p_tenant:tenant,p_recipient:user,p_scope:"contract",p_scope_id:project}});
 for(const bad of [
  {...offer,organization_id:other},{...offer,scope_id:other},{...offer,user_id:other},
  {...offer,options:[{...order,max_ends_at:null}]},{...offer,options:[{...order,max_ends_at:start}]},
 ]){
  const unavailable=fixture({offers:bad});
  assert.deepEqual(await port.manageAdminAccess(unavailable.db,"create_access_delegation",tenant,user,reason,patch,[order]),
   {error:"ROLE_DENIED"});
  assert.equal(unavailable.calls.length,1);
 }
});

test("the managed register reads a suspended published-order rule with its original expiry",async()=>{
 const suspendedAt="2026-12-03T08:30:00.123456+00:00";
 const paused={...record,module_key:"commerce",scope_key:"contract",ends_at:suspendedAt,
  suspension:{suspended_at:suspendedAt,original_ends_at:"2026-12-03T09:00:00+00:00"}};
 const client=fixture({canSuspend:true,rows:[{...paused,effect:"allow"}]});
 const result=await port.readManagedAdminAccess(client.db,tenant,user);
 assert.deepEqual(result,{ok:true,rules:[paused],canShorten:false,canSuspend:true});
 assert.equal(contract.canReactivateDelegation(paused,Date.parse("2026-12-03T08:40:00Z")),true);
 assert.equal(contract.canShortenDelegation(paused,Date.parse("2026-12-03T08:40:00Z")),false);
 assert.deepEqual(client.calls,[{name:"p6_admin_access_delegation_managed",args:{p_tenant:tenant,p_recipient:user}}]);
});

test("the delegation dialog bounds the register read and exposes a read-only retry",()=>{
 const dialog=readFileSync("src/components/admin/AdminAccessDelegationDialog.tsx","utf8");
 assert.match(dialog,/const registerKey=JSON.stringify\(\[tenantId,tenantReference,recipientId,readAttempt\]\)/);
 assert.match(dialog,/const currentRegister=register\?\.key===registerKey\?register:null/);
 assert.match(dialog,/AbortSignal\.timeout\(delegationRegisterTimeoutMs\)[\s\S]*AbortSignal\.any\(\[controller\.signal,deadline\]\)/);
 assert.match(dialog,/signal\.throwIfAborted\(\);[\s\S]*kind:"ready"[\s\S]*!controller\.signal\.aborted\)setRegister\(\{key:registerKey,kind:"unavailable"\}\)/);
 assert.match(dialog,/type="button" onClick=\{\(\)=>retryRead\(attempt=>attempt\+1\)\}/);
});

test("project offers preserve actual Finance eligibility and expiry, binding all identity fields",async()=>{
 const eligible=fixture();
 assert.deepEqual(await port.readAdminProjectDelegationOffers(eligible.db,tenant,user,project),
  {ok:true,options:projectOptions.options,checked_at:start});
 assert.deepEqual(eligible.calls,[{name:"p6_admin_access_delegation_options_for_object",
  args:{p_tenant:tenant,p_recipient:user,p_scope:"project",p_scope_id:project}}]);
 assert.deepEqual(await port.readAdminProjectDelegationOffers(fixture({offers:{...projectOptions,options:[]}}).db,tenant,user,project),
  {ok:true,options:[],checked_at:start});
 assert.deepEqual(await port.readAdminProjectDelegationOffers(fixture({offerError:{code:"42501"}}).db,tenant,user,project),
  {ok:false,status:403});
 for(const offers of [
  {...projectOptions,organization_id:other},{...projectOptions,user_id:other},{...projectOptions,scope_id:other},
  {...projectOptions,options:[{...option,max_ends_at:start}]},
  {...projectOptions,options:[{...option,permission_key:"WRITE",max_ends_at:null}]},
 ]){
  assert.deepEqual(await port.readAdminProjectDelegationOffers(fixture({offers}).db,tenant,user,project),
   {ok:false,status:503});
 }
});

test("the same offer route checks the exact Planning scope and never reuses a parent offer",async()=>{
 const scope="projects.planning" as const;
 const planning={...projectOptions,scope_key:scope,options:[{...option,module_key:"projects",scope_key:scope,max_ends_at:end}]};
 const eligible=fixture({offers:planning});
 assert.deepEqual(await port.readAdminProjectDelegationOffers(eligible.db,tenant,user,project,scope),
  {ok:true,options:planning.options,checked_at:start});
 assert.deepEqual(eligible.calls,[{name:"p6_admin_access_delegation_options_for_object",
  args:{p_tenant:tenant,p_recipient:user,p_scope:scope,p_scope_id:project}}]);
 for(const offers of [projectOptions,{...planning,options:[{...planning.options[0],module_key:"finance"}]},
  {...planning,options:[{...planning.options[0],permission_key:"APPROVE"}]}]){
  assert.deepEqual(await port.readAdminProjectDelegationOffers(fixture({offers}).db,tenant,user,project,scope),{ok:false,status:503});
 }
 const dialog=readFileSync("src/components/admin/AdminAccessDelegationDialog.tsx","utf8");
 assert.match(dialog,/JSON.stringify\(\[tenantId,recipientId,scopeId,offerScope\]\)/);
 assert.match(dialog,/Boolean\(projectKey&&permittedOffer/);
 const route=readFileSync("src/app/api/organizations/[orgId]/admin/delegations/route.ts","utf8");
 assert.match(route,/scopes.length>1\|\|!validScope/);
 assert.match(route,/isAdminProjectDelegationScope\(scope\)\s*&&\s*\(projects.length===1/);
});

test("project records inherit the exact Governance offer for writing or approval only",async()=>{
 const scope="projects.governance" as const;
 const write={module_key:"projects",permission_key:"WRITE",scope_key:scope};
 const approve={...write,permission_key:"APPROVE"};
 const offers={...projectOptions,scope_key:scope,options:[{...write,max_ends_at:end},{...approve,max_ends_at:end}]};
 const client=fixture({offers});
 assert.deepEqual(await port.readAdminProjectDelegationOffers(client.db,tenant,user,project,scope),
  {ok:true,options:offers.options,checked_at:start});
 assert.deepEqual(client.calls[0].args,{p_tenant:tenant,p_recipient:user,p_scope:scope,p_scope_id:project});
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([write,approve],"external"),[]);
 for(const tuple of [{...write,scope_key:"project"},{...write,module_key:"finance"},{...write,permission_key:"ADMIN"}]){
  assert.ok(!contract.validAdminAccessDelegationPayload("create_access_delegation",{...tuple,scope_id:project,ends_at:end}));
 }
 assert.equal(contract.adminProjectDelegationOffers(offers,tenant,user,project,"project"),null);
 assert.ok(contract.validAdminAccessDelegationPayload("create_access_delegation",{...write,scope_id:project,ends_at:end}));
});

test("the project staffing offer always binds READ, the project and a finite expiry",()=>{
 const staffing={module_key:"resources",permission_key:"READ",scope_key:"resources.staffing"};
 const expiry="2026-12-03T08:20:00Z";
 const mock={organization_id:tenant,user_id:user,scope_key:staffing.scope_key,scope_id:project,checked_at:start,
   options:[{...staffing,max_ends_at:expiry}]};
 assert.deepEqual(contract.adminProjectDelegationOffers(mock,tenant,user,project,"resources.staffing"),mock.options);
 assert.equal(contract.adminProjectDelegationOffers({...mock,options:[{...staffing,max_ends_at:null}]},
  tenant,user,project,"resources.staffing"),null);
 assert.equal(contract.adminProjectDelegationOffers(mock,tenant,user,project,"project"),null);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([staffing],"external"),[staffing]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...staffing,scope_id:project,ends_at:expiry}),true);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...staffing,scope_id:project}),false);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...staffing,permission_key:"WRITE",scope_id:project,ends_at:expiry}),false);
});

test("the Pilotage offer and write stay on the exact tenant scope and expiry",async()=>{
 const personal={module_key:"pilotage",permission_key:"READ",scope_key:"pilotage.access_sharing"};
 const expires="2026-12-03T08:20:00Z";
 const payload={...personal,scope_id:tenant,starts_at:null,ends_at:expires};
 const input={action:"create_access_delegation",tenantId:tenant,targetId:user,reason,payload};
 assert.deepEqual(parseAdminCommand(context,input).payload,payload);
 assert.throws(()=>parseAdminCommand(context,{...input,payload:{...payload,ends_at:null}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...input,payload:{...payload,permission_key:"SHARE"}}),/VALIDATION_ERROR/);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([option,personal],"external"),[personal]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([option,personal],"member"),[option,personal]);
 const offers={...projectOptions,scope_key:personal.scope_key,scope_id:tenant,options:[{...personal,max_ends_at:expires}]};
 for(const data of [projectOptions,{...offers,scope_id:other},{...offers,user_id:other},{...offers,options:[{...personal,max_ends_at:null}]}]){
  assert.equal(contract.adminPilotageDelegationOffers(data,tenant,user),null);
 }
 const saved={...record,...personal,scope_id:tenant,ends_at:expires};
 const successful=fixture({offers,rpc:saved,read:{...saved,effect:"allow"}});
 assert.deepEqual(await port.manageAdminAccess(successful.db,"create_access_delegation",tenant,user,reason,payload,[personal]),{receipt:saved});
 assert.deepEqual(successful.calls.map(call=>call.name),["p6_admin_access_delegation_options_for_object","p6_admin_access_delegation","p6_admin_access_delegation_read"]);
 assert.deepEqual(successful.calls[0].args,{p_tenant:tenant,p_recipient:user,p_scope:personal.scope_key,p_scope_id:tenant});
 for(const [changes,reply,expectedReads] of [
  [{scope_id:other},offers,0],
  [{ends_at:end},offers,1],
  [{ends_at:start},offers,1],
  [{},projectOptions,1],
 ] as const){
  const denied=fixture({offers:reply});
  assert.deepEqual(await port.manageAdminAccess(denied.db,"create_access_delegation",tenant,user,reason,{...payload,...changes},[personal]),{error:"ROLE_DENIED"});
  assert.equal(denied.calls.length,expectedReads);
 }
 const dialog=readFileSync("src/components/admin/AdminAccessDelegationDialog.tsx","utf8");
 assert.match(dialog,/const scopeId=tenantScope\?tenantId:/);
 assert.match(dialog,/adminTenantDelegationOffers\(data,tenantId,recipientId,scope\)/);
});

test("draft delegation cannot fall back to permanent access when an expiry is missing or invalid",()=>{
 const now=Date.parse(start);
 assert.equal(contract.adminDelegationExpiry("","",null,now),undefined);
 assert.equal(contract.adminDelegationExpiry("temporary","",null,now),undefined);
 assert.equal(contract.adminDelegationExpiry("temporary",start,null,now),undefined);
 assert.equal(contract.adminDelegationExpiry("temporary","bad-date",null,now),undefined);
 assert.equal(contract.adminDelegationExpiry("temporary",end,null,now),new Date(end).toISOString());
 assert.equal(contract.adminDelegationExpiry("permanent","",null,now),null);
 assert.equal(contract.adminDelegationExpiry("permanent","",end,now),undefined);
 assert.equal(contract.adminDelegationExpiry("",end,end,now),new Date(end).toISOString());
 assert.equal(contract.adminDelegationExpiry("", "2026-12-05T08:00:00Z",end,now),undefined);
 const local="2026-12-04T09:30";
 assert.equal(contract.adminDelegationExpiry("temporary",local,null,now),new Date(local).toISOString());
});

test("shortening is exposed only by the managed read and can only reduce the live validity window",async()=>{
 const expires="2026-12-03T08:20:00Z";
 const now=Date.parse(start);
 assert.ok(contract.isShorterDelegationExpiry(record,expires,now));
 assert.ok(contract.isShorterDelegationExpiry({...record,ends_at:null},expires,now));
 assert.ok(!contract.isShorterDelegationExpiry(record,end,now));
 assert.ok(!contract.isShorterDelegationExpiry(record,start,now));
 assert.ok(!contract.isShorterDelegationExpiry({...record,revoked_at:start},expires,now));
 assert.ok(!contract.isShorterDelegationExpiry({...record,starts_at:expires},expires,now));
 assert.ok(!contract.isShorterDelegationExpiry({...record,permission_key:"SHARE"},expires,now));
 const input={action:"shorten_access_delegation",tenantId:tenant,targetId:grant,reason,payload:{ends_at:expires}};
 assert.deepEqual(parseAdminCommand(context,input).payload,input.payload);
 assert.throws(()=>parseAdminCommand(context,{...input,payload:{ends_at:null}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...input,payload:{...input.payload,scope_id:other}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...input,tenantId:other}),/TENANT_DENIED/);
 const saved={...record,ends_at:expires};
 const activated=fixture({canShorten:true,rpc:saved,read:{...saved,effect:"allow"}});
 assert.deepEqual(await port.readManagedAdminAccess(activated.db,tenant,user),{ok:true,rules:[record],canShorten:true,canSuspend:false});
 assert.deepEqual(await port.manageAdminAccess(activated.db,"shorten_access_delegation",tenant,grant,reason,input.payload,[]),{receipt:saved});
 assert.equal(activated.calls[1].args.p_action,"shorten");
 assert.deepEqual(await port.manageAdminAccess(fixture().db,"shorten_access_delegation",tenant,grant,reason,input.payload,[]),
  {error:"MUTATION_VERIFICATION_PENDING"});
});

test("generic delegation validations isolate action fields, tenant and reason",()=>{
 const input={action:"create_access_delegation",tenantId:tenant,targetId:user,reason,payload:{...option,scope_id:project,starts_at:start,ends_at:end}};
 assert.equal(parseAdminCommand(context,input).targetId,user);
 assert.throws(()=>parseAdminCommand({...context,scope:"platform"},input),/ROLE_DENIED/);
 assert.throws(()=>parseAdminCommand(context,{...input,tenantId:other}),/TENANT_DENIED/);
 for(const payload of [{...input.payload,role:"admin"},{...input.payload,ends_at:"tomorrow"},{...input.payload,ends_at:start}]){
  assert.throws(()=>parseAdminCommand(context,{...input,payload}),/VALIDATION_ERROR/);
 }
 assert.throws(()=>parseAdminCommand(context,{...input,action:"extend_access_delegation"}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...input,action:"revoke_access_delegation"}),/VALIDATION_ERROR/);
});

test("create checks live authority options and verifies the exact persisted recipient and rule",async()=>{
 const testDb=fixture();
 const patch={...option,scope_id:project,starts_at:start,ends_at:end};
 assert.deepEqual(await port.manageAdminAccess(testDb.db,"create_access_delegation",tenant,user,reason,patch,[]),{error:"ROLE_DENIED"});
 assert.equal(testDb.calls.length,0);
 assert.deepEqual(await port.manageAdminAccess(testDb.db,"create_access_delegation",tenant,user,reason,patch,[option]),{receipt:record});
 assert.equal(testDb.calls[0].name,"p6_admin_access_delegation");
 assert.equal(testDb.calls[0].args.p_target,user);
 assert.deepEqual(testDb.calls[1],{name:"p6_admin_access_delegation_read",args:{p_tenant:tenant,p_grant:grant}});
});

test("WBS creation requires an exact advertised READ and an individual project",async()=>{
 const planning={module_key:"projects",permission_key:"READ",scope_key:"projects.planning"};
 const planningWrite={...planning,permission_key:"WRITE"};
 const wrongModule={...planning,module_key:"finance"};
 const optionsFor=(options:typeof planning[])=>contract.adminAccessDelegationOptions({organization_id:tenant,options},tenant)!
  .filter(contract.isAdminProjectDelegationOption);
 assert.deepEqual(optionsFor([option]),[option]);
 assert.deepEqual(optionsFor([option,planning,planningWrite,wrongModule]),[option,planning]);

 const patch={...planning,scope_id:project,starts_at:start,ends_at:end};
 const input={action:"create_access_delegation",tenantId:tenant,targetId:user,reason,payload:patch};
 assert.deepEqual(parseAdminCommand(context,input).payload,patch);
 for(const payload of [{...patch,...planningWrite},{...patch,...wrongModule},{...patch,scope_id:"all"}]){
  assert.throws(()=>parseAdminCommand(context,{...input,payload}),/VALIDATION_ERROR/);
 }
 assert.throws(()=>parseAdminCommand(context,{...input,tenantId:other}),/TENANT_DENIED/);

 const persisted={...record,...planning};
 const ready=fixture({rpc:persisted,read:{...persisted,effect:"allow"}});
 assert.deepEqual(await port.manageAdminAccess(ready.db,"create_access_delegation",tenant,user,reason,patch,[option]),{error:"ROLE_DENIED"});
 assert.equal(ready.calls.length,0);
 assert.deepEqual(await port.manageAdminAccess(ready.db,"create_access_delegation",tenant,user,reason,patch,[planning]),{receipt:persisted});
 assert.deepEqual(ready.calls[0].args,{
  p_tenant:tenant,p_action:"create",p_target:user,p_reason:reason,p_module:"projects",
  p_permission:"READ",p_scope:"projects.planning",p_scope_id:project,p_starts_at:start,p_ends_at:end,
 });
 assert.deepEqual(ready.calls[1],{name:"p6_admin_access_delegation_read",args:{p_tenant:tenant,p_grant:grant}});
});
test("project approval appears only for an exact, server advertised tuple",async()=>{
 const approve={...option,module_key:"projects",permission_key:"APPROVE"};
 const patch={...approve,scope_id:project,starts_at:start,ends_at:end};
 const input={action:"create_access_delegation",tenantId:tenant,targetId:user,reason,payload:patch};
 assert.deepEqual(parseAdminCommand(context,input).payload,patch);
 assert.throws(()=>parseAdminCommand(context,{...input,payload:{...patch,module_key:"finance"}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...input,payload:{...patch,scope_key:"projects.planning"}}),/VALIDATION_ERROR/);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([approve],"external"),[]);
 const persisted={...record,...approve};
 const ready=fixture({rpc:persisted,read:{...persisted,effect:"allow"}});
 assert.deepEqual(await port.manageAdminAccess(ready.db,"create_access_delegation",tenant,user,reason,patch,[option]),{error:"ROLE_DENIED"});
 assert.equal(ready.calls.length,0);
 assert.deepEqual(await port.manageAdminAccess(ready.db,"create_access_delegation",tenant,user,reason,patch,[approve]),{receipt:persisted});
 assert.equal(ready.calls[0].args.p_permission,"APPROVE");
});

test("extend and revoke verify the exact original grant and second read",async()=>{
 const extended={...record,ends_at:"2026-12-05T08:00:00Z"};
 const revoked={...record,revoked_at:"2026-12-03T11:00:00Z"};
 for(const [action,expected,patch] of [
  ["extend_access_delegation",extended,{ends_at:extended.ends_at}],
  ["revoke_access_delegation",revoked,{}],
 ] as const){
  const confirmed=fixture({rpc:expected,read:{...expected,effect:"allow"}});
  assert.deepEqual(await port.manageAdminAccess(confirmed.db,action,tenant,grant,reason,patch,[option]),{receipt:expected});
  const mismatch=fixture({rpc:expected,read:{...expected,organization_id:other,effect:"allow"}});
  assert.deepEqual(await port.manageAdminAccess(mismatch.db,action,tenant,grant,reason,patch,[option]),{error:"MUTATION_VERIFICATION_PENDING"});
 }
});

test("managed reads refuse missing rows, foreign recipients and non-allow grants",async()=>{
 const eligible=fixture();
 assert.deepEqual(await port.readManagedAdminAccess(eligible.db,tenant,user),{ok:true,rules:[record],canShorten:false,canSuspend:false});
 assert.deepEqual(eligible.calls,[{name:"p6_admin_access_delegation_managed",args:{p_tenant:tenant,p_recipient:user}}]);
 assert.deepEqual(await port.readManagedAdminAccess(fixture({managed:[],rows:[]}).db,tenant,user),{ok:true,rules:[],canShorten:false,canSuspend:false});
 for(const rows of [[],[{...record,user_id:other,effect:"allow"}],[{...record,effect:"deny"}]]){
  assert.deepEqual(await port.readManagedAdminAccess(fixture({rows}).db,tenant,user),{ok:false,status:503});
 }
});

test("the user action and tenant route fail closed and keep existing lifecycle guards",()=>{
 const contextSource=readFileSync("src/lib/server/admin/context.ts","utf8");
 const handler=readFileSync("src/lib/server/admin/commandHandler.ts","utf8");
 const view=readFileSync("src/components/admin/AdminProductActions.tsx","utf8");
 assert.match(contextSource,/mayReadTenantAccessCapabilities.*ROLE_SIMULATION_COOKIE/);
 assert.match(handler,/if\(!options\)return failure\("ADMIN_CUTOVER_REQUIRED",503\)/);
 assert.match(handler,/context.membershipLifecycleActions.some/);
 assert.match(view,/context.scope==="tenant"[\s\S]*?Array.isArray\(context.accessDelegationOptions\)/);
});


test("delegation options load only when needed and coalesce inside the render",async()=>{
 const contextSource=readFileSync("src/lib/server/admin/context.ts","utf8");
 const compiled=ts.transpileModule(contextSource,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const calls:string[]=[];
 let simulated=false;
 const load=()=>{
  const exported={} as typeof import("../../src/lib/server/admin/context.ts");
  const values:Record<string,unknown>={organizations:{id:tenant,name:"Asteria",slug:"asteria"},
   organization_members:{organization_id:tenant,role:"admin",status:"active"},platform_subscriptions:null};
  const db={
   auth:{getUser:async()=>({data:{user:{id:other}},error:null})},
   rpc:async(name:string)=>{
    calls.push(name);
    const data=name==="p6_admin_access_delegation_options"?{organization_id:tenant,options:[option]}
     :name==="p6one_authorize"?true:null;
    return {data,error:null};
   },
   from:(relation:string)=>{
    const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:values[relation],error:null})};
    return query;
   },
  };
  const reactCache=(fn:(...args:never[])=>unknown)=>{
   const rendered=new Map<string,unknown>();
   return (...args:never[])=>{
    const key=JSON.stringify(args);
    if(!rendered.has(key))rendered.set(key,fn(...args));
    return rendered.get(key);
   };
  };
  const dependencies:Record<string,unknown>={
   "server-only":{},react:{cache:reactCache},"next/headers":{cookies:async()=>({has:()=>simulated})},
   "./delegatedAudit":{getDelegatedAuditCapability:async()=>({canManage:false})},
   "@/lib/admin/adminInvitationCommandReceipt":{adminSupportsInvitationExpiry:()=>false,adminTenantInvitationActions:()=>[]},
   "@/lib/admin/adminAccessDelegation":contract,"@/lib/server/authorization/requireOrganizationAccess":{ROLE_SIMULATION_COOKIE:"simulation"},
   "@/lib/supabase/server":{createClient:async()=>db},
   "@/lib/admin/adminContext":{activeAdminMembership:()=>true,adminRole:()=>"tenant_admin",resolveAdminContext:()=>context,
    adminMembershipLifecycleActions:()=>[]},
  };
  new Function("require","exports",compiled)((name:string)=>{
   if(!Object.hasOwn(dependencies,name))throw Error("Unexpected dependency");
   return dependencies[name];
  },exported);
  return exported;
 };
 const catalogueCalls=()=>calls.filter(name=>name==="p6_admin_access_delegation_options").length;
 const first=load();
 await first.getAdminContext("tenant","asteria");
 assert.equal(catalogueCalls(),0);
 simulated=true;
 assert.equal(await first.getAdminDelegationOptions(context),null);
 assert.equal(catalogueCalls(),0);
 simulated=false;
 assert.deepEqual(await Promise.all([first.getAdminDelegationOptions(context),first.getAdminDelegationOptions(context)]),[[option],[option]]);
 assert.equal(catalogueCalls(),1);
 assert.deepEqual(await load().getAdminDelegationOptions(context),[option]);
 assert.equal(catalogueCalls(),2);
});

test("external recipient receives only the explicitly returned WBS read option",()=>{
 const planning={module_key:"projects",permission_key:"READ",scope_key:"projects.planning"};
 const write={...planning,permission_key:"WRITE"};
 const projectRead={...planning,scope_key:"project"};
 const options=[option,planning,projectRead,write];
 assert.deepEqual(contract.adminDelegationOptionsForRecipient(options,"external"),[planning]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([projectRead,option],"external"),[]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient(options,"member"),options);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient(options,"owner"),[]);
});

test("one timed Absences consultation cannot grant Staffing, RH parent or external access",()=>{
 const absence={module_key:"resources",permission_key:"READ",scope_key:"resources.absences"};
 assert.equal(contract.isAdminProjectDelegationOption(absence),true);
 assert.equal(contract.isAdminProjectDelegationOption({...absence,permission_key:"WRITE"}),false);
 assert.equal(contract.isAdminProjectDelegationOption({...absence,module_key:"projects"}),false);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([absence],"external"),[]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...absence,scope_id:project,ends_at:null}),false);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...absence,scope_id:project,ends_at:end}),true);
 const offer={organization_id:tenant,user_id:user,scope_key:absence.scope_key,scope_id:project,checked_at:start};
 assert.deepEqual(contract.adminProjectDelegationOffers({...offer,options:[{...absence,max_ends_at:end}]},tenant,user,project,"resources.absences"),[{...absence,max_ends_at:end}]);
 assert.equal(contract.adminProjectDelegationOffers({...offer,options:[{...absence,max_ends_at:null}]},tenant,user,project,"resources.absences"),null);
});

test("the GED audience offer binds a timed EXPORT to a single internal actor and version",()=>{
 const option={module_key:"documents",permission_key:"EXPORT",scope_key:"document"};
 const offer={organization_id:tenant,user_id:user,scope_key:"document",scope_id:project,checked_at:start,
  options:[{...option,max_ends_at:end}]};
 assert.deepEqual(contract.adminBusinessObjectDelegationOffers(offer,tenant,user,project,"document"),offer.options);
 assert.equal(contract.adminBusinessObjectDelegationOffers(offer,tenant,other,project,"document"),null);
 assert.equal(contract.adminBusinessObjectDelegationOffers({...offer,scope_id:other},tenant,user,project,"document"),null);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([option],"external"),[]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...option,scope_id:project,ends_at:end}),true);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...option,scope_id:project,ends_at:null}),false);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...option,scope_id:project,permission_key:"WRITE",ends_at:end}),false);
});

test("GED delivery evidence approval consumes a server offer for one exact dated version",()=>{
 const approval={module_key:"documents",permission_key:"APPROVE",scope_key:"document"};
 const offer={organization_id:tenant,user_id:user,scope_key:approval.scope_key,scope_id:project,
  checked_at:start,options:[{...approval,max_ends_at:end}]};
 assert.deepEqual(contract.adminBusinessObjectDelegationOffers(offer,tenant,user,project,"document"),offer.options);
 assert.equal(contract.adminBusinessObjectDelegationOffers(offer,tenant,user,other,"document"),null);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([approval],"external"),[]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...approval,scope_id:project,ends_at:end}),true);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...approval,scope_id:project,ends_at:null}),false);
 assert.equal(contract.isAdminBusinessObjectDelegationOption({...approval,scope_key:"tenant"}),false);
});

test("the finance overview offer is tenant-bound, timed and limited to the DAF profile",()=>{
 const option={module_key:"finance",permission_key:"READ",scope_key:"finance.overview"};
 const projectOption={module_key:"finance",permission_key:"READ",scope_key:"project"};
 const offer={organization_id:tenant,user_id:user,scope_key:option.scope_key,scope_id:tenant,checked_at:start,
  options:[{...option,max_ends_at:end}]};
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([option,projectOption],"finance_director"),[option]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([option,projectOption],"manager"),[projectOption]);
 assert.deepEqual(contract.adminTenantDelegationOffers(offer,tenant,user,"finance.overview"),offer.options);
 assert.equal(contract.adminTenantDelegationOffers({...offer,scope_id:other},tenant,user,"finance.overview"),null);
 assert.equal(contract.adminTenantDelegationOffers({...offer,options:[{...option,max_ends_at:null}]},tenant,user,"finance.overview"),null);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...option,scope_id:tenant,ends_at:end}),true);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...option,scope_id:tenant,ends_at:null}),false);
});

test("the server rechecks the dated DAF offer using the exact tenant before saving",async()=>{
 const finance={module_key:"finance",permission_key:"READ",scope_key:"finance.overview"};
 const payload={...finance,scope_id:tenant,starts_at:null,ends_at:end};
 const offer={organization_id:tenant,user_id:user,scope_key:finance.scope_key,scope_id:tenant,
  checked_at:start,options:[{...finance,max_ends_at:end}]};
 const saved={...record,...finance,scope_id:tenant};
 const eligible=fixture({offers:offer,rpc:saved,read:{...saved,effect:"allow"}});
 assert.deepEqual(await port.manageAdminAccess(eligible.db,"create_access_delegation",tenant,user,reason,payload,[finance]),{receipt:saved});
 assert.deepEqual(eligible.calls[0],{name:"p6_admin_access_delegation_options_for_object",
  args:{p_tenant:tenant,p_recipient:user,p_scope:"finance.overview",p_scope_id:tenant}});
 for (const [changes,reply,expectedReads] of [
  [{scope_id:other},offer,0],[{ends_at:null},offer,1],[{},projectOptions,1],[{},{...offer,user_id:other},1],
 ] as const) {
  const denied=fixture({offers:reply});
  assert.deepEqual(await port.manageAdminAccess(denied.db,"create_access_delegation",tenant,user,reason,{...payload,...changes},[finance]),{error:"ROLE_DENIED"});
  assert.equal(denied.calls.length,expectedReads);
 }
});

test("expense grants require separate timed READ and WRITE offers for the exact tenant",async()=>{
 const read={module_key:"finance",permission_key:"READ",scope_key:"finance.expenses"};
 const write={...read,permission_key:"WRITE"};
 const offer={organization_id:tenant,user_id:user,scope_key:read.scope_key,scope_id:tenant,checked_at:start,
  options:[{...read,max_ends_at:end},{...write,max_ends_at:end}]};
 const payload={...write,scope_id:tenant,starts_at:null,ends_at:end};
 const saved={...record,...write,scope_id:tenant};
 assert.deepEqual(contract.adminTenantDelegationOffers(offer,tenant,user,"finance.expenses"),offer.options);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([read,write],"external"),[]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([read,write],"finance_director"),[]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...payload,ends_at:null}),false);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...payload,permission_key:"APPROVE"}),false);
 const eligible=fixture({offers:offer,rpc:saved,read:{...saved,effect:"allow"}});
 assert.deepEqual(await port.manageAdminAccess(eligible.db,"create_access_delegation",tenant,user,reason,payload,[write]),{receipt:saved});
 const readOnly=fixture({offers:{...offer,options:[offer.options[0]]}});
 assert.deepEqual(await port.manageAdminAccess(readOnly.db,"create_access_delegation",tenant,user,reason,payload,[write]),{error:"ROLE_DENIED"});
 assert.equal(readOnly.calls.length,1);
});

test("the independent billing visa is a dated exact offer for an issued billing document",async()=>{
 const dialog=readFileSync("src/components/admin/AdminAccessDelegationDialog.tsx","utf8");
 assert.match(dialog,/const objectId=\(documentObject\|\|billingVisa\)\?\(adminDelegationObjectId\(exactVersion\)/);
 const visa={module_key:"finance",permission_key:"APPROVE",scope_key:"finance.billing"};
 const offer={organization_id:tenant,user_id:user,scope_key:visa.scope_key,scope_id:project,checked_at:start,
  options:[{...visa,max_ends_at:end}]};
 const payload={...visa,scope_id:project,starts_at:null,ends_at:end};
 const saved={...record,...visa,scope_id:project};
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([visa],"manager"),[visa]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([visa],"member"),[]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([visa],"external"),[]);
 assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...payload,ends_at:null}),false);
 assert.equal(contract.isAdminBusinessObjectDelegationOption({...visa,permission_key:"WRITE"}),false);
 const eligible=fixture({offers:offer,rpc:saved,read:{...saved,effect:"allow"}});
 assert.deepEqual(await port.manageAdminAccess(eligible.db,"create_access_delegation",tenant,user,reason,payload,[visa]),{receipt:saved});
 assert.deepEqual(eligible.calls[0],{name:"p6_admin_access_delegation_options_for_object",
  args:{p_tenant:tenant,p_recipient:user,p_scope:"finance.billing",p_scope_id:project}});
 assert.equal(contract.adminBusinessObjectDelegationOffers(offer,other,user,project,"finance.billing"),null);
 assert.equal(contract.adminBusinessObjectDelegationOffers(offer,tenant,user,other,"finance.billing"),null);
});

test("expense validation and Treasury settlement remain separate timed tenant offers",async()=>{
 const validation={module_key:"finance",permission_key:"VALIDATE",scope_key:"finance.expenses"};
 const treasury={module_key:"finance",permission_key:"WRITE",scope_key:"finance.cash"};
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([validation,treasury],"manager"),[validation,treasury]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([validation,treasury],"member"),[treasury]);
 assert.deepEqual(contract.adminDelegationOptionsForRecipient([validation,treasury],"external"),[]);
 assert.equal(contract.isAdminTenantDelegationOption({...treasury,permission_key:"VALIDATE"}),false);
 for(const option of [validation,treasury]){
  const offer={organization_id:tenant,user_id:user,scope_key:option.scope_key,scope_id:tenant,checked_at:start,
   options:[{...option,max_ends_at:end}]};
  const payload={...option,scope_id:tenant,starts_at:null,ends_at:end};
  const saved={...record,...option,scope_id:tenant};
  assert.equal(contract.validAdminAccessDelegationPayload("create_access_delegation",{...payload,ends_at:null}),false);
  const eligible=fixture({offers:offer,rpc:saved,read:{...saved,effect:"allow"}});
  assert.deepEqual(await port.manageAdminAccess(eligible.db,"create_access_delegation",tenant,user,reason,payload,[option]),{receipt:saved});
  assert.deepEqual(eligible.calls[0],{name:"p6_admin_access_delegation_options_for_object",
   args:{p_tenant:tenant,p_recipient:user,p_scope:option.scope_key,p_scope_id:tenant}});
  const denied=fixture({offers:offer});
  assert.deepEqual(await port.manageAdminAccess(denied.db,"create_access_delegation",tenant,user,reason,{...payload,scope_id:project},[option]),{error:"ROLE_DENIED"});
  assert.equal(denied.calls.length,0);
 }
});
