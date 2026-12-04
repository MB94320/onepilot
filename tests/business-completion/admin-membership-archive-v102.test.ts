import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";
import {readMembershipArchive} from "../../src/lib/admin/adminMembershipArchive.ts";
import {AdminDenied,adminMembershipDisplayStatus,type AdminContext} from "../../src/lib/admin/adminContext.ts";
import {parseAdminCommand} from "../../src/lib/admin/adminCommand.ts";

const tenant="10000000-0000-4000-8000-000000000001";
const user="20000000-0000-4000-8000-000000000004";
const actor="20000000-0000-4000-8000-000000000003";
const revokedAt="2026-12-03T08:00:00Z";
const archivedAt="2026-12-04T08:00:00Z";
const context:AdminContext={scope:"tenant",activeTenantId:tenant,tenantName:"Recette",tenantReference:"demo",
 actorId:actor,actorPlatformRole:null,actorTenantMembership:null,authoritySource:"tenant_admin",
 permissions:[],entitlements:[],entitlementPlanVersionId:null};

test("archive requests carry a scoped target and no changes to the membership",()=>{
 const command={action:"archive_membership",targetId:user,tenantId:tenant,reason:"Synthetic record retention"};
 assert.deepEqual(parseAdminCommand(context,command),{...command,payload:{}});
 assert.throws(()=>parseAdminCommand(context,{...command,payload:{status:"active"}}),/VALIDATION_ERROR/);
 assert.throws(()=>parseAdminCommand(context,{...command,targetId:actor}),/ROLE_DENIED/);
 assert.throws(()=>parseAdminCommand(context,{...command,tenantId:actor}),/TENANT_DENIED/);
 assert.throws(()=>parseAdminCommand({...context,scope:"platform",authoritySource:"platform_superadmin"},command),/ROLE_DENIED/);
});

test("archive verification distinguishes a revoked record from an archived record",()=>{
 const record={organization_id:tenant,user_id:user,status:"revoked",revoked_at:revokedAt,archived_at:null};
 assert.deepEqual(readMembershipArchive(record,tenant,user),{revokedAt,archivedAt:null});
 assert.deepEqual(readMembershipArchive({...record,archived_at:archivedAt},tenant,user),{revokedAt,archivedAt});
 assert.equal(readMembershipArchive({...record,archived_at:"2026-12-02T08:00:00Z"},tenant,user),null);
 assert.equal(readMembershipArchive({...record,archived_at:undefined},tenant,user),null);
 assert.equal(readMembershipArchive({...record,status:"active"},tenant,user),null);
 assert.equal(readMembershipArchive(record,tenant,actor),null);
});

test("the detail distinguishes expiry at the boundary, suspension and historic revocation",()=>{
 const membership={organization_id:tenant,status:"active",role:"member",ends_at:archivedAt};
 const now=Date.parse(archivedAt);
 assert.equal(adminMembershipDisplayStatus(membership,now-1),"active");
 assert.equal(adminMembershipDisplayStatus(membership,now),"expired");
 assert.equal(adminMembershipDisplayStatus({...membership,status:"suspended"},now-1),"suspended");
 assert.equal(adminMembershipDisplayStatus({...membership,revoked_at:revokedAt},now),"revoked");
});

test("the SaaS command requires exact independent archive readback",async()=>{
 const encoded=ts.transpileModule(readFileSync("src/lib/server/admin/commandHandler.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS},
 }).outputText;
 const row={organization_id:tenant,user_id:user,status:"revoked",revoked_at:revokedAt,archived_at:archivedAt};
 const calls:unknown[]=[];
 let current=row;
 const modules:Record<string,unknown>={
  "server-only":{},"next/server":{NextResponse:Response},"./context":{getAdminContext:async()=>({...context,membershipLifecycleActions:["revoke_membership"]})},
  "@/lib/admin/adminContext":{AdminDenied},"@/lib/admin/adminCommand":{parseAdminCommand},
  "@/lib/admin/adminInvitationCommandReceipt":{isAdminTenantInvitationAction:()=>false},"./invitationCommands":{},
  "@/lib/admin/adminAccessDelegation":{isAdminAccessDelegationAction:()=>false},"./accessDelegation":{},
  "@/lib/subscription/accountSubscriptionConfirmation":{},"@/lib/admin/adminMembershipArchive":{readMembershipArchive},
  "@/lib/supabase/server":{createClient:async()=>({rpc:async(name:string,args:unknown)=>{
   calls.push([name,args]);
   return {error:null,data:name==="p6_admin_command"?{result:row}:current};
  }})},
 };
 const handler={} as {handleAdminCommand(request:Request,scope:string,reference:string):Promise<Response>};
 new Function("require","exports",encoded)((name:string)=>modules[name],handler);
 const reason="Synthetic archive verification";
 const send=()=>handler.handleAdminCommand(new Request("https://p6one.test/api/organizations/demo/admin/commands",{
  method:"POST",headers:{origin:"https://p6one.test"},body:JSON.stringify({action:"archive_membership",targetId:user,tenantId:tenant,reason}),
 }),"tenant","demo");
 const success=await send();
 assert.equal(success.status,200);
 assert.equal((await success.json()).verified,true);
 assert.deepEqual(calls,[["p6_admin_command",{p_scope:"tenant",p_tenant:tenant,p_action:"archive_membership",p_target:user,p_reason:reason,p_payload:{}}],
  ["p6_admin_membership_archive_status",{p_tenant:tenant,p_target:user}]]);
 current={...row,user_id:actor};
 const mismatch=await send();
 assert.equal(mismatch.status,409);
 assert.equal((await mismatch.json()).error,"MUTATION_VERIFICATION_PENDING");
});
