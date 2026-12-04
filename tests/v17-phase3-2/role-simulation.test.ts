import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { createOrganizationAccessGuard, OrganizationAuthorizationError, type AuthorizationPort, type OrganizationAccessRequest } from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";
import { PILOT_ROUTE_POLICIES } from "../../src/lib/server/authorization/pilotRoutes.ts";

const request: OrganizationAccessRequest = { orgId: "tenant-a", ...PILOT_ROUTE_POLICIES.projectDetail, resource: { type: "project", id: "project-a" } };
const basePort: AuthorizationPort = {
  getInvitationModuleVeto: async () => false,
  getVerifiedUser: async () => ({ id: "founder" }),
  resolveOrganizationId: async () => "org-a",
  getMembership: async () => ({ role: "owner", status: "active" }),
  getPlatformSuperadmin: async () => ({ status: "active" }),
  getGrants: async () => [{ moduleKey: "projects", accessLevel: "admin", effect: "allow", status: "active" }],
  resourceBelongsToOrganization: async () => true,
  audit: async () => undefined,
};

test("simulation keeps the real account superadmin but evaluates the simulated role", async () => {
  const decision = await createOrganizationAccessGuard(basePort)(request, { simulation: { organizationId: "org-a", role: "project_director", sessionId: "simulation-a" } });
  assert.equal(decision.decisionSource, "role_simulation");
  assert.equal(decision.platformSuperadmin, false);
  assert.equal(decision.simulatedRole, "project_director");
});

test("simulation cannot elevate beyond the simulated external role", async () => {
  await assert.rejects(
    createOrganizationAccessGuard(basePort)(request, { simulation: { organizationId: "org-a", role: "external_supplier", sessionId: "simulation-a" } }),
    (error: unknown) => error instanceof OrganizationAuthorizationError && error.code === "ROLE_DENIED",
  );
});

test("simulation is rejected when the real superadmin is suspended", async () => {
  await assert.rejects(
    createOrganizationAccessGuard({ ...basePort, getPlatformSuperadmin: async () => ({ status: "suspended", suspendedAt: "2026-08-29T00:00:00Z" }) })(request, { simulation: { organizationId: "org-a", role: "admin", sessionId: "simulation-a" } }),
    (error: unknown) => error instanceof OrganizationAuthorizationError && error.code === "SUPERADMIN_INACTIVE",
  );
});

test("the SQL foundation stores only a token hash and audits start and stop", () => {
  const sql = readFileSync("docs/v17-phase3-2/candidates/V17_PLATFORM_ROLE_SIMULATION_LOCAL_CANDIDATE.sql", "utf8");
  assert.match(sql, /token_hash bytea/i);
  assert.match(sql, /digest\(raw_token, 'sha256'\)/i);
  assert.match(sql, /ROLE_SIMULATION_STARTED/);
  assert.match(sql, /ROLE_SIMULATION_STOPPED/);
  assert.match(sql, /ROLLBACK;\s*$/);
});
