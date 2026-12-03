import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
import type {AdminContext} from "../../src/lib/admin/adminContext.ts";
import * as commands from "../../src/lib/admin/adminCommand.ts";
import * as delegation from "../../src/lib/admin/adminAccessDelegation.ts";
import * as invitations from "../../src/lib/admin/adminInvitationCommandReceipt.ts";
import {adminCanOfferMembershipExpiry,adminMembershipLifecycleActions} from "../../src/lib/admin/adminContext.ts";
import {parseMembershipHistory} from "../../src/lib/admin/adminMembershipHistory.ts";

const tenant="10000000-0000-4000-8000-000000000001";
const actor="20000000-0000-4000-8000-000000000003";
const target="2a000000-0000-4000-8000-000000000004";
const expiry="2028-08-03T11:30:00.000Z";
const context:AdminContext={
 scope:"tenant",activeTenantId:tenant,tenantReference:"fixture",tenantName:"Fixture",actorId:actor,
 actorPlatformRole:null,actorTenantMembership:null,authoritySource:"tenant_admin",
 permissions:["READ","ADMIN"],entitlements:[],entitlementPlanVersionId:null,
 membershipLifecycleActions:["set_membership_expiry"],
};
const command={
 action:"set_membership_expiry",targetId:target.toUpperCase(),tenantId:tenant,reason:"Extend membership window",payload:{ends_at:expiry},
};

test("the capability and interface offer expiry only for active internal memberships of the selected tenant",()=>{
 const target={organization_id:tenant,role:"member",status:"active",ends_at:expiry};
 assert.deepEqual(adminMembershipLifecycleActions({authority:"tenant_admin",actions:["set_membership_expiry"]},"tenant_admin"),["set_membership_expiry"]);
 assert.equal(adminCanOfferMembershipExpiry(context,target),true);
 for(const denied of [{...target,role:"external"},{...target,role:"owner"},{...target,status:"suspended"},
  {...target,ends_at:"2000-01-01T00:00:00.000Z"},{...target,organization_id:actor}]){
  assert.equal(adminCanOfferMembershipExpiry(context,denied),false);
 }
 assert.equal(adminCanOfferMembershipExpiry({...context,membershipLifecycleActions:[]},target),false);
});

test("expiry accepts only a named UTC date from a tenant with the installed command",()=>{
 assert.deepEqual(commands.parseAdminCommand(context,command),{...command,targetId:target});
 assert.throws(()=>commands.parseAdminCommand({...context,scope:"platform"},command),/ROLE_DENIED/);
 assert.throws(()=>commands.parseAdminCommand({...context,membershipLifecycleActions:[]},command),/ROLE_DENIED/);
 for(const payload of [{},{ends_at:null},{ends_at:"infinity"},{ends_at:expiry,status:"active"},{ends_at:"2028-08-03"}]){
  assert.throws(()=>commands.parseAdminCommand(context,{...command,payload}),/VALIDATION_ERROR/);
 }
});

const source=ts.transpileModule(readFileSync("src/lib/server/admin/commandHandler.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS},
}).outputText;
class AdminDenied extends Error {readonly code="FORBIDDEN";readonly status=403;}
function mount({actualExpiry=expiry,returnedExpiry=expiry}:{actualExpiry?:string;returnedExpiry?:string}={}){
 const calls:unknown[]=[];
 const imports:Record<string,unknown>={
  "server-only":{},
  "next/server":{NextResponse:Response},
  "./context":{getAdminContext:async()=>context},
  "@/lib/admin/adminContext":{AdminDenied},
  "@/lib/admin/adminCommand":commands,
  "@/lib/admin/adminInvitationCommandReceipt":invitations,
  "./invitationCommands":{},
  "@/lib/admin/adminAccessDelegation":delegation,
  "./accessDelegation":{},
  "@/lib/subscription/accountSubscriptionConfirmation":{},
  "@/lib/supabase/server":{createClient:async()=>({
   rpc:async(name:string,args:unknown)=>{
    calls.push([name,args]);
    return {error:null,data:{result:{organization_id:tenant,user_id:target,ends_at:returnedExpiry}}};
   },
   from:(table:string)=>{
    const query={
     select:(fields:string)=>{calls.push([table,fields]);return query;},
     eq:(column:string,value:string)=>{calls.push([column,value]);return query;},
     maybeSingle:async()=>({error:null,data:{ends_at:actualExpiry,status:"active"}}),
    };
    return query;
   },
  })},
 };
 const fallback=createRequire(import.meta.url);
 const handlers={} as {handleAdminCommand(request:Request,scope:string,reference:string):Promise<Response>};
 new Function("require","exports",source)((path:string)=>imports[path]??fallback(path),handlers);
 return {calls,send:()=>handlers.handleAdminCommand(new Request("https://p6one.test/api/organizations/fixture/admin/commands",{
  method:"POST",headers:{origin:"https://p6one.test","sec-fetch-site":"same-origin"},body:JSON.stringify(command),
 }),"tenant","fixture")};
}

test("actual command handler verifies the same expiry for the exact tenant and recipient",async()=>{
 const good=mount();
 const success=await good.send();
 assert.equal(success.status,200);
 assert.equal((await success.json()).verified,true);
 assert.deepEqual(good.calls.slice(-3),[["organization_members","ends_at,status"],["organization_id",tenant],["user_id",target]]);
 assert.equal((await mount({actualExpiry:"2028-08-04T11:30:00Z"}).send()).status,409);
 assert.equal((await mount({returnedExpiry:"2028-08-04T11:30:00Z"}).send()).status,409);
});

test("scoped history exposes the new transition while discarding its raw audit metadata",()=>{
 const event={id:"42",organization_id:tenant,target_id:target,target_type:"membership",result:"success",
  action_key:"admin.set_membership_expiry",occurred_at:expiry,metadata:{private:"hidden"}};
 assert.deepEqual(parseMembershipHistory([event],tenant,target),{rows:[{id:"42",action:event.action_key,occurredAt:expiry}],limited:false});
 assert.equal(parseMembershipHistory([{...event,organization_id:actor}],tenant,target),null);
});
