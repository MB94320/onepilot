import assert from "node:assert/strict";
import test from "node:test";
import { createOrganizationAccessGuard, OrganizationAuthorizationError, type AuthorizationPort } from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";
import { PILOT_ROUTE_POLICIES } from "../../src/lib/server/authorization/pilotRoutes.ts";

const resources = new Map([
  ["presaleDetail", { type: "presale_offer" as const, id: "resource-a" }],
  ["orderDetail", { type: "order" as const, id: "resource-a" }],
  ["projectDetail", { type: "project" as const, id: "resource-a" }],
]);

for (const [name, policy] of Object.entries(PILOT_ROUTE_POLICIES)) {
  test(`${name}: admin org autorisé, membre scopé, tenant B refusé`, async () => {
    const makePort = (granted: boolean, role = "admin"): AuthorizationPort => ({
      getInvitationModuleVeto: async () => false,
      getVerifiedUser: async () => ({ id: "user-a" }),
      resolveOrganizationId: async (reference) => reference === "tenant-a" ? "org-a" : reference === "tenant-b" ? "org-b" : null,
      getMembership: async (organizationId) => organizationId === "org-a" ? { role, status: "active" } : null,
      getPlatformSuperadmin: async () => null,
      getGrants: async () => granted ? [{
        effect: "allow", moduleKey: policy.module, submoduleKeys: policy.submodule ? [policy.submodule] : [],
        actionKeys: [policy.action], accessLevel: policy.action === "admin" ? "admin" : policy.action === "edit" ? "edit" : "view", status: "active",
      }] : [],
      resourceBelongsToOrganization: async ({ organizationId, id }) => organizationId === "org-a" && id === "resource-a",
      audit: async () => undefined,
    });
    const resource = resources.get(name);
    const request = { orgId: "tenant-a", ...policy, ...(resource ? { resource } : {}) };
    const allowed = await createOrganizationAccessGuard(makePort(false))(request);
    assert.equal(allowed.organizationId, "org-a");
    assert.equal(allowed.decisionSource, "membership_role");
    await assert.rejects(createOrganizationAccessGuard(makePort(false))({ ...request, orgId: "tenant-b" }), OrganizationAuthorizationError);
    if ("allowedRoles" in policy && policy.allowedRoles.includes("member" as never)) {
      const directMember = await createOrganizationAccessGuard(makePort(false, "member"))(request);
      assert.equal(directMember.decisionSource, "membership_role");
    } else {
      await assert.rejects(createOrganizationAccessGuard(makePort(false, "member"))(request), OrganizationAuthorizationError);
    }
    const scopedMember = await createOrganizationAccessGuard(makePort(true, "member"))(request);
    assert.equal(scopedMember.decisionSource, "allowedRoles" in policy && policy.allowedRoles.includes("member" as never) ? "membership_role" : "grant");
  });
}

test("les trois routes détail refusent un UUID cross-tenant", async () => {
  for (const name of ["presaleDetail", "orderDetail", "projectDetail"] as const) {
    const policy = PILOT_ROUTE_POLICIES[name];
    const port: AuthorizationPort = {
      getInvitationModuleVeto: async () => false,
      getVerifiedUser: async () => ({ id: "user-a" }), resolveOrganizationId: async () => "org-a",
      getMembership: async () => ({ role: "admin", status: "active" }), getPlatformSuperadmin: async () => null,
      getGrants: async () => [{ effect: "allow", moduleKey: policy.module, submoduleKeys: [policy.submodule], actionKeys: [policy.action], accessLevel: policy.action === "edit" ? "edit" : "view", status: "active" }],
      resourceBelongsToOrganization: async () => false, audit: async () => undefined,
    };
    await assert.rejects(createOrganizationAccessGuard(port)({ orgId: "tenant-a", ...policy, resource: { ...resources.get(name)!, id: "resource-b" } }), OrganizationAuthorizationError);
  }
});
