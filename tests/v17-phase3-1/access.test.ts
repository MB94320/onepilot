import assert from "node:assert/strict";
import test from "node:test";
import { createOrganizationAccessGuard, OrganizationAuthorizationError, type AuthorizationPort, type OrganizationAccessRequest } from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";
import { PILOT_ROUTE_POLICIES } from "../../src/lib/server/authorization/pilotRoutes.ts";

const now = new Date("2026-08-29T10:00:00.000Z");
const projectRequest: OrganizationAccessRequest = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.projectDetail, resource: { type: "project", id: "project-a" } };

function port(overrides: Partial<AuthorizationPort> = {}): AuthorizationPort {
  return {
    getInvitationModuleVeto: async () => false,
    getVerifiedUser: async () => ({ id: "user-a" }),
    resolveOrganizationId: async (reference) => reference === "tenant-a" ? "org-a" : reference === "tenant-b" ? "org-b" : null,
    getMembership: async (organizationId) => organizationId === "org-a" ? { role: "member", status: "active" } : null,
    getPlatformSuperadmin: async () => null,
    getGrants: async () => [],
    resourceBelongsToOrganization: async ({ organizationId, id }) => organizationId === "org-a" && id === "project-a",
    audit: async () => undefined,
    now: () => now,
    ...overrides,
  };
}

async function denied(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error: unknown) => error instanceof OrganizationAuthorizationError && error.code === code);
}

test("normal user remains denied without a scoped grant", async () => {
  await denied(createOrganizationAccessGuard(port())(projectRequest), "GRANT_DENIED");
});

test("organization admin is allowed on organization-scoped administration without a platform grant", async () => {
  const request: OrganizationAccessRequest = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.administration };
  const decision = await createOrganizationAccessGuard(port({
    getMembership: async () => ({ role: "admin", status: "active" }),
  }))(request);
  assert.equal(decision.decisionSource, "membership_role");
  assert.equal(decision.role, "admin");
});

test("an explicit deny still wins over an authorized organization role", async () => {
  const request: OrganizationAccessRequest = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.administration };
  await denied(createOrganizationAccessGuard(port({
    getMembership: async () => ({ role: "owner", status: "active" }),
    getGrants: async () => [{ moduleKey: "workspace", submoduleKeys: ["administration"], actionKeys: ["admin"], accessLevel: "admin", effect: "deny", status: "active" }],
  }))(request), "EXPLICIT_DENY");
});

test("active platform superadmin is allowed and suspended superadmin is denied", async () => {
  const active = await createOrganizationAccessGuard(port({ getMembership: async () => null, getPlatformSuperadmin: async () => ({ status: "active", startsAt: "2026-01-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z" }) }))(projectRequest);
  assert.equal(active.decisionSource, "platform_superadmin");
  await denied(createOrganizationAccessGuard(port({ getMembership: async () => null, getPlatformSuperadmin: async () => ({ status: "suspended", suspendedAt: "2026-08-01T00:00:00Z" }) }))(projectRequest), "SUPERADMIN_INACTIVE");
});

test("cross-tenant project remains denied before grants are considered", async () => {
  await denied(createOrganizationAccessGuard(port())({ ...projectRequest, orgId: "tenant-b" }), "NO_MEMBERSHIP");
});

test("project detail guard requests view, not edit", () => {
  assert.equal(PILOT_ROUTE_POLICIES.projectDetail.action, "view");
});
