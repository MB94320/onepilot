import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthorizationService,
  EntitlementService,
  ErrorRegistry,
  StatusRegistry,
  assertActionContract,
  type TenantContext,
} from "../../src/lib/v18-core/index.ts";

const a: TenantContext = {
  tenantId: "tenant-a",
  userId: "member-a",
  role: "member",
  entitlementKeys: new Set(["module.projects", "module.documents"]),
  scopeKeys: new Set(["project:project-a"]),
  platformFounder: false,
};

test("tenant boundary denies A to B before any business permission", () => {
  const decision = new AuthorizationService().evaluate(a, {
    tenantId: "tenant-b", module: "projects", permission: "READ",
  });
  assert.deepEqual(decision, { allowed: false, code: "TENANT_DENIED", source: "tenant_boundary" });
});

test("entitlement, role and scope are independent boundaries", () => {
  const service = new AuthorizationService();
  assert.equal(service.evaluate(a, { tenantId: "tenant-a", module: "finance", permission: "READ" }).code, "ENTITLEMENT_DENIED");
  assert.equal(service.evaluate(a, { tenantId: "tenant-a", module: "projects", permission: "APPROVE" }).code, "ROLE_DENIED");
  assert.equal(service.evaluate(a, { tenantId: "tenant-a", module: "projects", permission: "READ", scope: "project", scopeId: "project-b" }).code, "GRANT_DENIED");
  assert.equal(service.evaluate(a, { tenantId: "tenant-a", module: "projects", permission: "READ", scope: "project", scopeId: "project-a" }).allowed, true);
});

test("an explicit deny wins over role and scope", () => {
  const decision = new AuthorizationService().evaluate(a, {
    tenantId: "tenant-a", module: "projects", permission: "READ", scope: "project", scopeId: "project-a",
  }, [{ tenantId: "tenant-a", userId: "member-a", module: "projects", permission: "READ", scope: "project", scopeId: "project-a", effect: "deny" }]);
  assert.equal(decision.code, "GRANT_DENIED");
  assert.equal(decision.source, "explicit_deny");
});

test("Founder is global without a tenant membership bypass in client code", () => {
  const founder = { ...a, tenantId: "platform", role: "platform_founder" as const, platformFounder: true, entitlementKeys: new Set<string>(), scopeKeys: new Set<string>() };
  assert.equal(new AuthorizationService().evaluate(founder, { tenantId: "tenant-c", module: "admin", permission: "ADMIN" }).allowed, true);
});

test("entitlements stay distinct from permissions", () => {
  assert.equal(new EntitlementService().enabled(a, "module.projects"), true);
  assert.equal(new EntitlementService().enabled(a, "module.finance"), false);
});

test("visible actions require a real handler, navigation or submit", () => {
  assert.throws(() => assertActionContract({ id: "ghost", label: "Fantôme" }), /sans effet réel/);
  assert.doesNotThrow(() => assertActionContract({ id: "open", label: "Ouvrir", href: "/projets" }));
});

test("shared French status and error registries are canonical", () => {
  assert.equal(StatusRegistry.PENDING.fr, "En attente");
  assert.equal(ErrorRegistry.TENANT_DENIED, "Vous n’avez pas accès à cette organisation.");
});
