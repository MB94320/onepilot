import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import type { AdminContext } from "../../src/lib/admin/adminContext.ts";
import * as adminContext from "../../src/lib/admin/adminContext.ts";
import * as history from "../../src/lib/admin/adminMembershipHistory.ts";

const oldBuild = "6770c389bf091dccc3b07e25a1a414571538691b";
const tenant = "10000000-0000-4000-8000-000000000001";
const user = "20000000-0000-4000-8000-000000000004";
const baseActions = ["suspend_membership", "reactivate_membership", "set_membership_role", "set_membership_expiry"];
const previousCapability = { authority: "tenant_admin", external_role_transition: true, actions: baseActions };
const fullCapability = { ...previousCapability, actions: [...baseActions, "revoke_membership"] };
const suspension = {
 id: "49", action_key: "admin.suspend_membership", occurred_at: "2026-12-03T11:24:00.000123Z",
 organization_id: tenant, target_id: user, target_type: "membership", result: "success",
};
const revocation = { ...suspension, id: "50", action_key: "admin.revoke_membership" };
const context: AdminContext = {
 scope: "tenant", activeTenantId: tenant, tenantReference: "fixture", tenantName: "Fixture",
 actorId: "20000000-0000-4000-8000-000000000003", actorPlatformRole: null, actorTenantMembership: null,
 authoritySource: "tenant_admin", permissions: ["READ", "ADMIN"], entitlements: [], entitlementPlanVersionId: null,
};

function moduleExports<T>(source:string, imports:Record<string,unknown> = {}):T {
 const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
 const exported = {};
 new Function("require", "exports", compiled)((name:string) => {
  assert.ok(name in imports, "Unexpected import: "+name);
  return imports[name];
 }, exported);
 return exported as T;
}

test("the actual previous build accepts legacy contracts and fails closed on new action types", () => {
 const source = (path:string) => execFileSync("git", ["show", oldBuild+":"+path], { encoding:"utf8" });
 const oldContext = moduleExports<typeof adminContext>(source("src/lib/admin/adminContext.ts"));
 const oldHistory = moduleExports<typeof history>(source("src/lib/admin/adminMembershipHistory.ts"));
 assert.deepEqual(oldContext.adminMembershipLifecycleActions(previousCapability, "tenant_admin"), baseActions);
 assert.deepEqual(oldContext.adminMembershipLifecycleActions(fullCapability, "tenant_admin"), []);
 assert.equal(oldHistory.parseMembershipHistory([suspension], tenant, user)?.rows.length, 1);
 assert.equal(oldHistory.parseMembershipHistory([revocation, suspension], tenant, user), null);
 assert.equal(history.parseMembershipHistory([revocation, suspension], tenant, user)?.rows.length, 2);
});

type RpcResult = { data:unknown; error:null|{code:string;message:string} };
function rpcMock(responses:Record<string,RpcResult>) {
 const calls:Array<[string,unknown]> = [];
 return { calls, rpc: async (name:string, args:unknown) => {
  calls.push([name,args]);
  assert.ok(name in responses,"Unexpected RPC: "+name);
  return responses[name];
 } };
}
const absent = (name:string):RpcResult => ({data:null,error:{code:"PGRST202",message:"Function public."+name+" is absent"}});
const denied:RpcResult = {data:null,error:{code:"42501",message:"MFA_REQUIRED"}};
const capabilityRpc = "p6_admin_membership_capabilities";
const pageRpc = "p6_admin_membership_history_page";

test("the current server requests v2 capabilities and uses legacy only if v2 is absent", async () => {
 const source = readFileSync("src/lib/server/admin/context.ts", "utf8") + "\nexport {readMembershipCapabilities};";
 const { readMembershipCapabilities } = moduleExports<{ readMembershipCapabilities(db:unknown,tenant:string):Promise<RpcResult> }>(source, {
  "server-only":{},react:{cache:(fn:unknown)=>fn},"next/headers":{},"./delegatedAudit":{},
  "@/lib/admin/adminInvitationCommandReceipt":{},"@/lib/admin/adminAccessDelegation":{},
  "@/lib/server/authorization/requireOrganizationAccess":{},"@/lib/supabase/server":{},
  "@/lib/admin/adminContext":adminContext,
 });
 const current = rpcMock({[capabilityRpc+"_v2"]:{data:fullCapability,error:null}});
 assert.deepEqual((await readMembershipCapabilities(current,tenant)).data,fullCapability);
 const previous = rpcMock({[capabilityRpc+"_v2"]:absent(capabilityRpc+"_v2"),[capabilityRpc]:{data:previousCapability,error:null}});
 assert.deepEqual((await readMembershipCapabilities(previous,tenant)).data,previousCapability);
 assert.deepEqual(previous.calls,[[capabilityRpc+"_v2",{p_tenant:tenant}],[capabilityRpc,{p_tenant:tenant}]]);
 const forbidden = rpcMock({[capabilityRpc+"_v2"]:denied});
 assert.deepEqual(await readMembershipCapabilities(forbidden,tenant),denied);
});

test("current paged history fetches full v2 data and preserves the cursor through a legacy fallback", async () => {
 const source = readFileSync("src/lib/server/admin/readModel.ts", "utf8");
 const mount = (db:unknown) => moduleExports<{
  readAdminMembershipHistory(ctx:AdminContext,id:string,cursor?:history.MembershipHistoryCursor):
  Promise<{rows:Array<{id:string}>}>;
 }>(source, {
  "server-only":{},"@/lib/supabase/server":{createClient:async()=>db},
  "@/lib/admin/adminContext":{...adminContext,requireAdminSection:()=>{}},
  "./readModelCore":{},"@/lib/admin/adminMembershipHistory":history,
 });
 const response = (rows:unknown[]):RpcResult => ({data:{organization_id:tenant,user_id:user,rows},error:null});
 const versioned = rpcMock({[pageRpc+"_v2"]:response([revocation,suspension])});
 assert.deepEqual((await mount(versioned).readAdminMembershipHistory(context,user)).rows.map(row=>row.id),["50","49"]);
 const previous = rpcMock({[pageRpc+"_v2"]:absent(pageRpc+"_v2"),[pageRpc]:response([suspension])});
 await mount(previous).readAdminMembershipHistory(context,user,{occurredAt:revocation.occurred_at,id:revocation.id});
 assert.deepEqual(previous.calls[0]?.[1],previous.calls[1]?.[1]);
 assert.equal(previous.calls[1]?.[0],pageRpc);
 const forbidden = rpcMock({[pageRpc+"_v2"]:denied});
 await assert.rejects(mount(forbidden).readAdminMembershipHistory(context,user),/FORBIDDEN/);
});
