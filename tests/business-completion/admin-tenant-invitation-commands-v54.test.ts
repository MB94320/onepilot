import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as contract from "../../src/lib/admin/adminInvitationCommandReceipt.ts";
import type * as server from "../../src/lib/server/admin/invitationCommands.ts";
import type {AdminContext} from "../../src/lib/admin/adminContext.ts";
import {parseAdminCommand} from "../../src/lib/admin/adminCommand.ts";

const tenant="10000000-0000-4000-8000-000000000001";
const foreign="10000000-0000-4000-8000-000000000002";
const target="20000000-0000-4000-8000-000000000001";
const context:AdminContext={
 scope:"tenant",activeTenantId:tenant,tenantReference:"asteria",tenantName:"Asteria",
 actorId:target,actorPlatformRole:null,actorTenantMembership:null,authoritySource:"tenant_admin",
 permissions:["READ","ADMIN"],entitlements:[],entitlementPlanVersionId:null,membershipLifecycleActions:["set_membership_role"],
};
const pending={
 invitation_id:target,organization_id:tenant,status:"pending",sent_at:null,revoked_at:null,
 intended_role:"member",module_keys:["profile","projects"],email_sent:false,
};
const payload={role:"member",module_keys:["projects","profile","profile"]};
const reason="Synthetic invitation test";
const revoked={...pending,status:"revoked",revoked_at:"2026-12-03T08:00:00Z"};

const output=ts.transpileModule(readFileSync("src/lib/server/admin/invitationCommands.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
const port={} as typeof server;
new Function("require","exports",output)((id:string)=>{
 if(id==="server-only")return {};
 if(id==="@/lib/admin/adminInvitationCommandReceipt")return contract;
 throw Error("Unexpected module");
},port);

function fixture(wrote:unknown=pending,read:unknown=wrote){
 const calls:Array<{name:string;args:Record<string,unknown>}>=[];
 const db={rpc:async(name:string,args:Record<string,unknown>)=>{
  calls.push({name,args});
  return {data:name==="p6_admin_invitation_command"?wrote:read,error:null};
 }} as unknown as Parameters<typeof server.administerTenantInvitation>[0];
 return {db,calls};
}

test("tenant invitation commands require the exact verified live authority and capability",()=>{
 const option={organization_id:tenant,authority:"tenant_admin",actions:["create_invitation","cancel_invitation"]};
 assert.deepEqual(contract.adminTenantInvitationActions(option,tenant,"tenant_admin"),["create_invitation","cancel_invitation"]);
 assert.deepEqual(contract.adminTenantInvitationActions(option,foreign,"tenant_admin"),[]);
 assert.deepEqual(contract.adminTenantInvitationActions(option,tenant,"tenant_owner"),[]);
 assert.deepEqual(contract.adminTenantInvitationActions({...option,actions:["send_invitation"]},tenant,"tenant_admin"),[]);
 assert.equal(contract.canOfferAdminInvitationAction(context,"create_invitation"),false);
 assert.equal(contract.canOfferAdminInvitationAction({...context,invitationActions:["cancel_invitation"]},"cancel_invitation"),true);
});

test("preparation verifies the exact saved modules, role and lack of sending using a second RPC",async()=>{
 const good=fixture();
 assert.deepEqual(await port.administerTenantInvitation(good.db,tenant,"create_invitation",target,reason,payload),{receipt:pending});
 assert.deepEqual(good.calls,[
  {name:"p6_admin_invitation_command",args:{p_tenant:tenant,p_action:"create_invitation",p_target:target,p_reason:reason,p_payload:payload}},
  {name:"p6_admin_invitation_read",args:{p_tenant:tenant,p_target:target}},
 ]);
 const invalid=fixture();
 assert.deepEqual(await port.administerTenantInvitation(invalid.db,tenant,"create_invitation",target,"Tiny",payload),{error:"VALIDATION_ERROR"});
 assert.deepEqual(invalid.calls,[]);
 for(const delta of [{intended_role:"admin"},{module_keys:[]},{sent_at:"2026-12-03T08:00:00Z"},{email_sent:true},{organization_id:foreign}]){
  const mismatch=fixture({...pending,...delta});
  assert.deepEqual(await port.administerTenantInvitation(mismatch.db,tenant,"create_invitation",target,reason,payload),{error:"MUTATION_VERIFICATION_PENDING"});
 }
});

test("cancellation preserves the prior send timestamp and only succeeds with matching committed readback",async()=>{
 const sent={...revoked,sent_at:"2026-12-02T09:00:00Z"};
 assert.deepEqual(await port.administerTenantInvitation(fixture(sent).db,tenant,"cancel_invitation",target,reason,{}),{receipt:sent});
 for(const Readback of [pending,{...revoked,organization_id:foreign},{...revoked,revoked_at:"invalid"}]){
  assert.deepEqual(await port.administerTenantInvitation(fixture(revoked,Readback).db,tenant,"cancel_invitation",target,reason,{}),{error:"MUTATION_VERIFICATION_PENDING"});
 }
});

test("a dated invitation requires the verified tenant capability and the exact expiry at both reads",async()=>{
 const expires=new Date(Date.now()+20*60_000).toISOString();
 const option={organization_id:tenant,authority:"tenant_admin",actions:["create_invitation"],supports_membership_expiry:true};
 assert.equal(contract.adminSupportsInvitationExpiry(option,tenant,"tenant_admin"),true);
 assert.equal(contract.adminSupportsInvitationExpiry(option,foreign,"tenant_admin"),false);
 assert.equal(contract.adminSupportsInvitationExpiry(option,tenant,"platform_superadmin"),false);
 assert.equal(contract.adminSupportsInvitationExpiry({...option,supports_membership_expiry:undefined},tenant,"tenant_admin"),false);
 const input={action:"create_invitation",targetId:target,reason,payload:{...payload,email:"member@example.test",ends_at:expires}};
 assert.throws(()=>parseAdminCommand(context,input),/ROLE_DENIED/);
 const available={...context,supportsInvitationMembershipExpiry:true};
 assert.equal(parseAdminCommand(available,input).payload.ends_at,expires);
 for(const ends_at of [null,"yesterday","2000-01-01T10:00:00Z"]){
  assert.throws(()=>parseAdminCommand(available,{...input,payload:{...input.payload,ends_at}}),/VALIDATION_ERROR/);
 }
 const dated={...pending,ends_at:expires};
 assert.deepEqual(await port.administerTenantInvitation(fixture(dated).db,tenant,"create_invitation",target,reason,input.payload),{receipt:dated});
 assert.deepEqual(await port.administerTenantInvitation(fixture(pending).db,tenant,"create_invitation",target,reason,input.payload),
  {error:"MUTATION_VERIFICATION_PENDING"});
 assert.deepEqual(await port.administerTenantInvitation(fixture(dated,pending).db,tenant,"create_invitation",target,reason,input.payload),
  {error:"MUTATION_VERIFICATION_PENDING"});
});

test("tenant invitation actions are gated independently of membership commands and server capability excludes simulation",()=>{
 const adminContext=readFileSync("src/lib/server/admin/context.ts","utf8");
 const handler=readFileSync("src/lib/server/admin/commandHandler.ts","utf8");
 const workspace=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 assert.match(adminContext,/mayReadTenantAccessCapabilities.*ROLE_SIMULATION_COOKIE/);
 assert.match(adminContext,/mayReadTenantAccessCapabilities\?db.rpc\("p6_admin_invitation_capability"/);
 assert.match(handler,/scope==="tenant"&&isAdminTenantInvitationAction\(command.action\)/);
 assert.match(handler,/if\(!canOfferAdminInvitationAction\(context,command.action\)\)return failure\("ADMIN_CUTOVER_REQUIRED",503\)/);
 assert.match(workspace,/isInvitation && productOptions && canOfferAdminInvitationAction\(context,"create_invitation"\)/);
});
