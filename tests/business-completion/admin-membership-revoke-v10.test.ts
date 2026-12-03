import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import type { AdminContext } from "../../src/lib/admin/adminContext.ts";
import * as commands from "../../src/lib/admin/adminCommand.ts";
import * as delegation from "../../src/lib/admin/adminAccessDelegation.ts";
import * as invitations from "../../src/lib/admin/adminInvitationCommandReceipt.ts";
import { adminCanOfferMembershipRevocation, adminMembershipLifecycleActions } from "../../src/lib/admin/adminContext.ts";
import { parseMembershipHistory } from "../../src/lib/admin/adminMembershipHistory.ts";

const tenant = "10000000-0000-4000-8000-000000000001";
const foreignTenant = "10000000-0000-4000-8000-000000000002";
const actor = "20000000-0000-4000-8000-000000000003";
const target = "2a000000-0000-4000-8000-000000000004";
const revokedAt = "2028-08-03T11:30:00+00:00";
const context: AdminContext = {
 scope: "tenant", activeTenantId: tenant, tenantReference: "fixture", tenantName: "Fixture", actorId: actor,
 actorPlatformRole: null, actorTenantMembership: null, authoritySource: "tenant_admin",
 permissions: ["READ", "ADMIN"], entitlements: [], entitlementPlanVersionId: null,
 membershipLifecycleActions: ["revoke_membership"],
};
const command = { action: "revoke_membership", targetId: target.toUpperCase(), tenantId: tenant, reason: "End membership", payload: {} };

test("revocation is offered only for started internal memberships that have not been revoked", () => {
 const member = { organization_id: tenant, role: "member", status: "active", starts_at: "2027-01-01", ends_at: "2028-01-01" };
 const now = Date.parse(revokedAt);
 assert.deepEqual(adminMembershipLifecycleActions({ authority: "tenant_admin", actions: ["revoke_membership"] }, "tenant_admin"), ["revoke_membership"]);
 assert.equal(adminCanOfferMembershipRevocation(context, member, now), true);
 assert.equal(adminCanOfferMembershipRevocation(context, { ...member, status: "suspended" }, now), true);
 for (const denied of [
  { ...member, starts_at: "2029-01-01" }, { ...member, status: "revoked" },
  { ...member, revoked_at: revokedAt }, { ...member, role: "owner" },
  { ...member, role: "admin" }, { ...member, role: "external" }, { ...member, organization_id: foreignTenant },
 ]) assert.equal(adminCanOfferMembershipRevocation(context, denied, now), false);
 assert.equal(adminCanOfferMembershipRevocation({ ...context, membershipLifecycleActions: [] }, member, now), false);
});

test("command accepts only a user target and empty payload in the verified tenant", () => {
 assert.deepEqual(commands.parseAdminCommand(context, command), { ...command, targetId: target });
 assert.throws(() => commands.parseAdminCommand({ ...context, scope: "platform" }, command), /ROLE_DENIED/);
 assert.throws(() => commands.parseAdminCommand({ ...context, membershipLifecycleActions: [] }, command), /ROLE_DENIED/);
 assert.throws(() => commands.parseAdminCommand(context, { ...command, tenantId: foreignTenant }));
 assert.throws(() => commands.parseAdminCommand(context, { ...command, payload: { status: "active" } }), /VALIDATION_ERROR/);
 assert.throws(() => commands.parseAdminCommand(context, { ...command, targetId: "fixture" }), /VALIDATION_ERROR/);
});

const source = ts.transpileModule(readFileSync("src/lib/server/admin/commandHandler.ts", "utf8"), {
 compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
class AdminDenied extends Error { readonly code = "FORBIDDEN"; readonly status = 403; }
const row = { status: "revoked", revoked_at: revokedAt, suspended_at: null };
const receipt = { ...row, organization_id: tenant, user_id: target };
function mount(actual: unknown = row, returned: unknown = receipt) {
 const calls: unknown[] = [];
 const imports: Record<string, unknown> = {
  "server-only": {},
  "next/server": { NextResponse: Response },
  "./context": { getAdminContext: async () => context },
  "@/lib/admin/adminContext": { AdminDenied },
  "@/lib/admin/adminCommand": commands,
  "@/lib/admin/adminInvitationCommandReceipt": invitations,
  "./invitationCommands": {},
  "@/lib/admin/adminAccessDelegation": delegation,
  "./accessDelegation": {},
  "@/lib/subscription/accountSubscriptionConfirmation": {},
  "@/lib/supabase/server": { createClient: async () => ({
   rpc: async (name: string, args: unknown) => { calls.push([name, args]); return { error: null, data: { result: returned } }; },
   from: (table: string) => {
    const query = {
     select: (fields: string) => { calls.push([table, fields]); return query; },
     eq: (column: string, value: string) => { calls.push([column, value]); return query; },
     maybeSingle: async () => ({ error: null, data: actual }),
    };
    return query;
   },
  }) },
 };
 const fallback = createRequire(import.meta.url);
 const handlers = {} as { handleAdminCommand(request: Request, scope: string, reference: string): Promise<Response> };
 new Function("require", "exports", source)((path: string) => imports[path] ?? fallback(path), handlers);
 return { calls, send: () => handlers.handleAdminCommand(new Request("https://p6one.test/api/organizations/fixture/admin/commands", {
  method: "POST", headers: { origin: "https://p6one.test", "sec-fetch-site": "same-origin" }, body: JSON.stringify(command),
 }), "tenant", "fixture") };
}

test("actual command verifies durable revocation, exact tenant and recipient", async () => {
 const good = mount();
 const success = await good.send();
 assert.equal(success.status, 200);
 assert.equal((await success.json()).verified, true);
 assert.deepEqual(good.calls.slice(-3), [["organization_members", "status,revoked_at,suspended_at"], ["organization_id", tenant], ["user_id", target]]);
 for (const rejected of [
  mount({ ...row, status: "suspended" }), mount({ ...row, suspended_at: revokedAt }),
  mount({ ...row, revoked_at: null }), mount(row, { ...receipt, user_id: actor }),
  mount(row, { ...receipt, organization_id: foreignTenant }),
 ]) assert.equal((await rejected.send()).status, 409);
});

test("revocation appears in scoped history without audit metadata", () => {
 const event = { id: "42", organization_id: tenant, target_id: target, target_type: "membership", result: "success",
  action_key: "admin.revoke_membership", occurred_at: revokedAt, metadata: { private: "hidden" } };
 assert.deepEqual(parseMembershipHistory([event], tenant, target), {
  rows: [{ id: "42", action: event.action_key, occurredAt: revokedAt }], limited: false,
 });
 assert.equal(parseMembershipHistory([{ ...event, organization_id: foreignTenant }], tenant, target), null);
});
