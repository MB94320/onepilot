import assert from "node:assert/strict";
import test from "node:test";

import {
  CANONICAL_OBJECT_DECISIONS,
  computeCompetencyGap,
  evaluateResourcePermission,
  isExternalInvitationActive,
  normalizeExternalOrganizationRoles,
  type ResourceGrant,
} from "../../src/lib/canonical/models.ts";

test("chaque concept Phase 2 possède exactement une décision canonique", () => {
  assert.equal(CANONICAL_OBJECT_DECISIONS.length, 7);
  assert.equal(
    new Set(CANONICAL_OBJECT_DECISIONS.map((decision) => decision.concept)).size,
    7,
  );
});

test("les rôles Tiers sont multi-rôles, normalisés et dédupliqués", () => {
  assert.deepEqual(
    normalizeExternalOrganizationRoles([" Client ", "supplier", "client"]),
    ["client", "supplier"],
  );
  assert.throws(() => normalizeExternalOrganizationRoles(["academy"]));
});

test("le gap de compétence détermine l'aptitude au staffing", () => {
  assert.deepEqual(computeCompetencyGap(2, 3), {
    currentLevel: 2,
    requiredLevel: 3,
    targetLevel: 3,
    gap: 1,
    staffingReady: false,
  });
  assert.equal(computeCompetencyGap(4, 3).staffingReady, true);
  assert.throws(() => computeCompetencyGap(5, 3), RangeError);
});

test("un deny actif gagne toujours sur un allow actif", () => {
  const base: Omit<ResourceGrant, "effect"> = {
    tenantId: "org-a",
    resourceType: "project",
    resourceId: "project-a",
    permission: "READ",
  };
  assert.equal(evaluateResourcePermission([
    { ...base, effect: "allow" },
    { ...base, effect: "deny" },
  ], { ...base, now: new Date("2026-08-28T10:00:00Z") }), false);
});

test("un grant d'un autre tenant ou expiré ne donne aucun accès", () => {
  const grants: ResourceGrant[] = [{
    tenantId: "org-b",
    resourceType: "project",
    resourceId: "project-a",
    permission: "WRITE",
    effect: "allow",
    expiresAt: "2026-08-27T00:00:00Z",
  }];
  assert.equal(evaluateResourcePermission(grants, {
    tenantId: "org-a",
    resourceType: "project",
    resourceId: "project-a",
    permission: "WRITE",
    now: new Date("2026-08-28T10:00:00Z"),
  }), false);
});

test("une invitation externe exige acceptation nominative et non-expiration", () => {
  const invitation = {
    status: "accepted" as const,
    acceptedByUserId: "user-a",
    expiresAt: "2026-09-30T00:00:00Z",
  };
  assert.equal(isExternalInvitationActive(invitation, "user-a", new Date("2026-08-28T10:00:00Z")), true);
  assert.equal(isExternalInvitationActive(invitation, "user-b", new Date("2026-08-28T10:00:00Z")), false);
  assert.equal(isExternalInvitationActive(invitation, "user-a", new Date("2026-10-01T00:00:00Z")), false);
});
