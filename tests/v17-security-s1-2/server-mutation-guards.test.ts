import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { createOrganizationAccessGuard, OrganizationAuthorizationError, type AuthorizationPort } from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";
import { lifecycleStatusFor, sanitizeProjectMutationPatch } from "../../src/lib/projects/projectMutationContract.ts";

const NOW = new Date("2026-09-09T12:00:00.000Z");
const ORG_A = "20000000-0000-4000-8000-000000000001";
const ORG_B = "20000000-0000-4000-8000-000000000002";
const PROJECT_A = "50000000-0000-4000-8000-000000000001";

function port(overrides: Partial<AuthorizationPort> = {}): AuthorizationPort {
  return {
    getInvitationModuleVeto: async () => false,
    getVerifiedUser: async () => ({ id: "10000000-0000-4000-8000-000000000001" }),
    resolveOrganizationId: async (value) => value === "org-a" ? ORG_A : value === "org-b" ? ORG_B : null,
    getMembership: async (org) => org === ORG_A ? { role: "member", status: "active" } : null,
    getPlatformSuperadmin: async () => null,
    getGrants: async () => [],
    resourceBelongsToOrganization: async ({ organizationId, id }) => organizationId === ORG_A && id === PROJECT_A,
    audit: async () => undefined,
    now: () => NOW,
    ...overrides,
  };
}

const request = (action: "edit" | "archive", orgId = "org-a", resourceId = PROJECT_A) => ({
  orgId,
  module: "projects" as const,
  submodule: "portefeuille projets",
  action,
  authorizeMembershipRoles: false,
  requireMembership: true,
  resource: { type: "project" as const, id: resourceId },
});

async function denied(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error) => error instanceof OrganizationAuthorizationError && error.code === code);
}

test("ordinary member is denied without an explicit Project mutation grant", async () => {
  await denied(createOrganizationAccessGuard(port())(request("edit")), "GRANT_DENIED");
});

test("authorized Project actor and Owner with explicit grants are allowed", async () => {
  for (const role of ["member", "owner"] as const) {
    const guard = createOrganizationAccessGuard(port({
      getMembership: async () => ({ role, status: "active" }),
      getGrants: async () => [{ moduleKey: "projects", submoduleKeys: ["portefeuille projets"], actionKeys: ["edit", "archive"], accessLevel: "edit", effect: "allow", status: "active" }],
    }));
    assert.equal((await guard(request("edit"))).decisionSource, "grant");
    assert.equal((await guard(request("archive"))).decisionSource, "grant");
  }
});

test("active Platform Superadmin still requires active membership and correct tenant resource", async () => {
  const active = { status: "active", startsAt: "2026-09-09T10:00:00.000Z" };
  const allowed = createOrganizationAccessGuard(port({ getPlatformSuperadmin: async () => active }));
  assert.equal((await allowed(request("edit"))).decisionSource, "platform_superadmin");
  const noMembership = createOrganizationAccessGuard(port({ getMembership: async () => null, getPlatformSuperadmin: async () => active }));
  await denied(noMembership(request("edit")), "NO_MEMBERSHIP");
  await denied(allowed(request("edit", "org-a", "50000000-0000-4000-8000-000000000099")), "RESOURCE_TENANT_MISMATCH");
});

test("suspended, revoked, future and expired Superadmin records do not authorize", async () => {
  const records = [
    { status: "suspended", suspendedAt: NOW.toISOString() },
    { status: "revoked", revokedAt: NOW.toISOString() },
    { status: "active", startsAt: "2026-09-10T00:00:00.000Z" },
    { status: "active", endsAt: "2026-09-09T11:59:59.000Z" },
  ];
  for (const record of records) {
    await denied(createOrganizationAccessGuard(port({ getPlatformSuperadmin: async () => record }))(request("edit")), "GRANT_DENIED");
  }
});

test("mutation payload allowlist blocks tenant, identity and lifecycle escalation", () => {
  assert.deepEqual(sanitizeProjectMutationPatch("project_projects", { name: "Projet autorisé", priority: "high" }), { ok: true, patch: { name: "Projet autorisé", priority: "high" } });
  assert.deepEqual(sanitizeProjectMutationPatch("project_projects", { organization_id: ORG_B }), { ok: false, code: "MUTATION_FIELD_NOT_ALLOWED" });
  assert.deepEqual(sanitizeProjectMutationPatch("project_projects", { archived_at: NOW.toISOString() }), { ok: false, code: "MUTATION_FIELD_NOT_ALLOWED" });
  assert.equal(lifecycleStatusFor("project_projects", "archive", "management"), "archived");
  assert.equal(lifecycleStatusFor("project_projects", "reactivate", "management"), "active");
});

test("real Project ActionMenu writes route through the server endpoint", () => {
  const route = readFileSync("src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts", "utf8");
  const management = readFileSync("src/components/projects/ProjectManagementPage.tsx", "utf8");
  const detail = readFileSync("src/components/projects/ProjectDetailPage.tsx", "utf8");
  assert.match(route, /requireServerMutation/);
  assert.match(route, /resource: \{ type: "project", id: projectId \}/);
  assert.match(route, /\.update\(updatePatch\)/);
  assert.match(management, /mutateProjectRecord/);
  assert.match(detail, /mutateProjectRecord/);
});
