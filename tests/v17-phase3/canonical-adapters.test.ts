import assert from "node:assert/strict";
import test from "node:test";

import {
  assertCompetencyActionType,
  buildExternalOrganizationBackfillPlan,
  normalizeActionOrigin,
  projectTimeProjection,
  resolveCanonicalProject,
  validateCanonicalAction,
  type CanonicalAction,
} from "../../src/lib/canonical/adapters.ts";
import {
  computeCompetencyGap,
  evaluateResourcePermission,
} from "../../src/lib/canonical/models.ts";

test("Tiers agrège les rôles d'un prospect relié au client sans double saisie", () => {
  const plan = buildExternalOrganizationBackfillPlan([
    {
      source: "clients",
      legacyId: "client-a",
      organizationId: "org-a",
      name: "Aero Client",
      address: "1 rue du Test",
      postalCode: "75001",
      city: "Paris",
      contactName: "Claire Client",
      email: "claire@example.test",
    },
    {
      source: "prospects",
      legacyId: "prospect-a",
      organizationId: "org-a",
      name: "Opportunity A",
      linkedClientId: "client-a",
    },
  ]);
  assert.equal(plan.organizations.length, 1);
  assert.deepEqual(plan.organizations[0].roles, ["client", "prospect"]);
  assert.equal(plan.contacts.length, 1);
  assert.equal(plan.organizations[0].reviewRequired, false);
});

test("Tiers ne fusionne jamais deux noms seuls", () => {
  const plan = buildExternalOrganizationBackfillPlan([
    { source: "clients", legacyId: "a", organizationId: "org-a", name: "Homonyme" },
    { source: "project_clients", legacyId: "b", organizationId: "org-a", name: "Homonyme" },
  ]);
  assert.equal(plan.organizations.length, 2);
  assert.equal(plan.organizations.every((row) => row.reviewRequired), true);
});

test("companies sans rôle externe qualifié reste exclu du backfill automatique", () => {
  const plan = buildExternalOrganizationBackfillPlan([
    { source: "companies", legacyId: "company-a", organizationId: "org-a", name: "Internal Company" },
  ]);
  assert.equal(plan.organizations.length, 0);
  assert.match(plan.excluded[0].reason, /qualifié manuellement/i);
});

test("Projet se résout par bridge explicite ou source exacte, jamais par le nom", () => {
  const candidates = [{ id: "canonical-a", organizationId: "org-a", legacyProjectId: "legacy-a", name: "Same name" }];
  assert.equal(resolveCanonicalProject({ id: "legacy-a", organizationId: "org-a", name: "Same name" }, candidates).status, "candidate");
  assert.equal(resolveCanonicalProject({ id: "legacy-b", organizationId: "org-a", name: "Same name" }, candidates).status, "unmapped");
  assert.equal(resolveCanonicalProject({ id: "legacy-a", organizationId: "org-b", name: "Same name" }, candidates).status, "unmapped");
});

test("Action transverse ferme Qualité/Risque seulement avec preuve et progression complète", () => {
  const base: CanonicalAction = {
    id: "action-a",
    organizationId: "org-a",
    title: "Traiter la cause racine",
    origin: "nonconformity",
    sourceEntityId: "nc-a",
    priority: "high",
    status: "completed",
    progressPercent: 100,
    evidenceUrl: "evidence/nc-a.pdf",
    effectivenessStatus: "pending",
  };
  assert.equal(validateCanonicalAction(base), base);
  assert.throws(() => validateCanonicalAction({ ...base, evidenceUrl: null }), /without evidence/i);
  assert.throws(() => validateCanonicalAction({ ...base, progressPercent: 80 }), /100 percent/i);
  assert.equal(normalizeActionOrigin(" CAPA "), "capa");
  assert.throws(() => normalizeActionOrigin("academy"));
});

test("Temps est saisi dans RH puis projeté sans seconde saisie Projet", () => {
  const projection = projectTimeProjection({
    id: "time-a",
    organizationId: "org-a",
    employeeId: "employee-a",
    activityDate: "2026-08-28",
    durationHours: 7.5,
    status: "submitted",
    canonicalProjectId: "project-a",
    canonicalTaskId: "task-a",
  });
  assert.equal(projection?.sourceHrTimeEntryId, "time-a");
  assert.equal(projection?.projectId, "project-a");
  assert.equal(projectTimeProjection({
    id: "time-internal",
    organizationId: "org-a",
    employeeId: "employee-a",
    activityDate: "2026-08-28",
    durationHours: 1,
    status: "draft",
  }), null);
});

test("Compétences couvre gap, action fermée et aptitude staffing", () => {
  assert.deepEqual(computeCompetencyGap(1, 3), {
    currentLevel: 1,
    requiredLevel: 3,
    targetLevel: 3,
    gap: 2,
    staffingReady: false,
  });
  assert.equal(assertCompetencyActionType("work_situation"), "work_situation");
  assert.equal(assertCompetencyActionType("external_training"), "external_training");
  assert.throws(() => assertCompetencyActionType("course"));
});

test("ACL multi-module applique tenant, objet, permission, expiration et deny prioritaire", () => {
  const grants = [
    { tenantId: "org-a", resourceType: "document", resourceId: "doc-a", permission: "SHARE" as const, effect: "allow" as const },
    { tenantId: "org-a", resourceType: "document", resourceId: "doc-a", permission: "SHARE" as const, effect: "deny" as const },
  ];
  assert.equal(evaluateResourcePermission(grants, { tenantId: "org-a", resourceType: "document", resourceId: "doc-a", permission: "SHARE" }), false);
  assert.equal(evaluateResourcePermission(grants.slice(0, 1), { tenantId: "org-b", resourceType: "document", resourceId: "doc-a", permission: "SHARE" }), false);
  assert.equal(evaluateResourcePermission(grants.slice(0, 1), { tenantId: "org-a", resourceType: "document", resourceId: "doc-a", permission: "WRITE" }), false);
});
