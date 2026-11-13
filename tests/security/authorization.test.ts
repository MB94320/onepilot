import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrganizationAccessGuard,
  OrganizationAuthorizationError,
  type AuthorizationPort,
  type AuthorizationReason,
  type PlatformAccessGrant,
} from "../../src/lib/server/authorization/requireOrganizationAccessCore.ts";

const NOW = new Date("2026-08-27T10:00:00.000Z");
const baseGrant: PlatformAccessGrant = {
  effect: "allow", moduleKey: "projects", submoduleKeys: ["planning"], actionKeys: ["view"], status: "active",
  accessLevel: "view",
  startsAt: "2026-01-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z",
};
const baseRequest = { orgId: "tenant-a", module: "projects", submodule: "planning", action: "view" } as const;

function makePort(overrides: Partial<AuthorizationPort> = {}) {
  const audits: Parameters<AuthorizationPort["audit"]>[0][] = [];
  const port: AuthorizationPort = {
    getVerifiedUser: async () => ({ id: "user-a" }),
    resolveOrganizationId: async (reference) => reference === "tenant-a" ? "org-a" : reference === "tenant-b" ? "org-b" : null,
    getMembership: async (organizationId) => organizationId === "org-a" ? { role: "manager", status: "active" } : null,
    getPlatformSuperadmin: async () => null,
    getGrants: async () => [baseGrant],
    resourceBelongsToOrganization: async ({ organizationId, id }) => organizationId === "org-a" && id === "resource-a",
    audit: async (event) => { audits.push(event); },
    now: () => NOW,
    ...overrides,
  };
  return { port, audits };
}

async function expectError(promise: Promise<unknown>, code: AuthorizationReason, status: number) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof OrganizationAuthorizationError);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return true;
  });
}

test("refuse sans session", async () => {
  const { port } = makePort({ getVerifiedUser: async () => null });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "NO_SESSION", 401);
});

test("refuse une organisation inconnue", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, orgId: "missing" }), "ORGANIZATION_NOT_FOUND", 404);
});

test("refuse un membership absent et le cross-tenant A vers B", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, orgId: "tenant-b" }), "NO_MEMBERSHIP", 403);
});

test("autorise un membership actif avec allow explicite", async () => {
  const { port, audits } = makePort();
  const decision = await createOrganizationAccessGuard(port)(baseRequest);
  assert.equal(decision.organizationId, "org-a");
  assert.equal(decision.decisionSource, "grant");
  assert.equal(audits.at(-1)?.decision, "allow");
});

test("refuse un membership suspendu", async () => {
  const { port } = makePort({ getMembership: async () => ({ role: "manager", status: "suspended" }) });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "MEMBERSHIP_INACTIVE", 403);
});

test("refuse un rôle insuffisant", async () => {
  const { port } = makePort({ getMembership: async () => ({ role: "member", status: "active" }) });
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, allowedRoles: ["owner", "admin"] }), "ROLE_DENIED", 403);
});

test("refuse un module interdit", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, module: "finance" }), "GRANT_DENIED", 403);
});

test("refuse un sous-module interdit", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, submodule: "performance" }), "GRANT_DENIED", 403);
});

test("refuse une action interdite", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "edit" }), "GRANT_DENIED", 403);
});

test("refuse un grant expiré", async () => {
  const { port } = makePort({ getGrants: async () => [{ ...baseGrant, endsAt: "2026-01-01T00:00:00.000Z" }] });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "GRANT_EXPIRED", 403);
});

test("le deny explicite gagne sur allow", async () => {
  const { port } = makePort({ getGrants: async () => [baseGrant, { ...baseGrant, effect: "deny" }] });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "EXPLICIT_DENY", 403);
});

test("permission_matrix réduit un action_key global sans créer de sur-droit", async () => {
  const { port } = makePort({ getGrants: async () => [{
    ...baseGrant,
    actionKeys: ["view", "edit"],
    accessLevel: "edit",
    permissionMatrix: { planning: "view" },
  }] });
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "edit" }), "GRANT_DENIED", 403);
});

test("refuse export sans droit explicite", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "export" }), "GRANT_DENIED", 403);
});

test("refuse share sans droit explicite", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, action: "share" }), "GRANT_DENIED", 403);
});

test("autorise un superadmin de registre actif et audite le bypass", async () => {
  const { port, audits } = makePort({
    getMembership: async () => null,
    getPlatformSuperadmin: async () => ({ status: "active", startsAt: "2026-01-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" }),
    getGrants: async () => [],
  });
  const decision = await createOrganizationAccessGuard(port)(baseRequest);
  assert.equal(decision.platformSuperadmin, true);
  assert.equal(audits.at(-1)?.reason, "PLATFORM_SUPERADMIN");
});

test("refuse un superadmin suspendu ou expiré", async () => {
  const { port } = makePort({
    getMembership: async () => null,
    getPlatformSuperadmin: async () => ({ status: "suspended", endsAt: "2026-01-01T00:00:00.000Z" }),
  });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "SUPERADMIN_INACTIVE", 403);
});

test("refuse un UUID métier direct appartenant à un autre tenant", async () => {
  const { port } = makePort();
  await expectError(createOrganizationAccessGuard(port)({ ...baseRequest, resource: { type: "project", id: "resource-b" } }), "RESOURCE_TENANT_MISMATCH", 404);
});

test("échoue fermé si l’audit est indisponible", async () => {
  const { port } = makePort({ audit: async () => { throw new Error("audit unavailable"); } });
  await expectError(createOrganizationAccessGuard(port)(baseRequest), "AUDIT_UNAVAILABLE", 503);
});

test("documents: READ grant is not EXPORT, export grant is scoped and explicit deny wins",async()=>{
 const grant:PlatformAccessGrant={...baseGrant,moduleKey:'documents',submoduleKeys:['catalogue'],actionKeys:['view'],accessLevel:'view',canExport:false};
 const read={orgId:'tenant-a',module:'documents',submodule:'catalogue',action:'view'} as const;
 const {port,audits}=makePort({getGrants:async()=>[grant]});
 assert.equal((await createOrganizationAccessGuard(port)(read)).decisionSource,'grant');
 await expectError(createOrganizationAccessGuard(port)({...read,action:'export',authorizeMembershipRoles:false}),'GRANT_DENIED',403);
 const exportGrant={...grant,actionKeys:['export'],canExport:true};
 port.getGrants=async()=>[exportGrant];
 assert.equal((await createOrganizationAccessGuard(port)({...read,action:'export',authorizeMembershipRoles:false})).decisionSource,'grant');
 await expectError(createOrganizationAccessGuard(port)({...read,submodule:'confidentiel',action:'export'}),'GRANT_DENIED',403);
 port.getGrants=async()=>[exportGrant,{...exportGrant,effect:'deny'}];
 await expectError(createOrganizationAccessGuard(port)({...read,action:'export'}),'EXPLICIT_DENY',403);
 assert.equal(audits.at(-1)?.decision,'deny');
});
