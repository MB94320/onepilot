import assert from "node:assert/strict";
import test from "node:test";
import {
  assistedRecoveryReviewEligible,
  BOOTSTRAP_REVIEW_REQUIREMENTS,
  recoveryStatusPresentation,
  reviewBootstrapPrerequisites,
  sameRecoveryBinding,
  type RecoveryBinding,
  type RecoveryReviewEvidence,
} from "../../src/lib/auth/mfaRecoveryReview.ts";

// Synthetic unit fixtures: not QA accounts, real evidence, sessions or credentials.
const now = Date.parse("2026-10-21T12:00:00Z");
const binding: RecoveryBinding = {
  requestId: "unit-request", environment: "qa", authProjectId: "unit-auth-project",
  subjectId: "unit-founder", tenantId: null,
};
function evidence(): RecoveryReviewEvidence[] {
  return BOOTSTRAP_REVIEW_REQUIREMENTS.map((requirement) => ({
    requirement, binding, evidenceReference: `unit-evidence:${requirement}`,
    result: "verified", verifiedAt: now - 1_000, validUntil: now + 60_000,
  }));
}
const review = (records: readonly RecoveryReviewEvidence[], target = binding, time = now) =>
  reviewBootstrapPrerequisites({ binding: target, evidence: records, now: time });

test("missing evidence stays blocked without authorizing an Auth operation", () => {
  const result = review([]);
  assert.equal(result.status, "BLOCKED");
  assert.equal(result.executionAuthorized, false);
  assert.deepEqual(result.blockers, [...BOOTSTRAP_REVIEW_REQUIREMENTS]);
});

test("complete UNIT evidence permits QA review only, never revocation", () => {
  assert.deepEqual(review(evidence()), {
    status: "READY_FOR_QA_REVIEW", executionAuthorized: false, blockers: [],
  });
});

for (const requirement of BOOTSTRAP_REVIEW_REQUIREMENTS) {
  test(`bootstrap fails closed without ${requirement}`, () => {
    const records = evidence().filter((record) => record.requirement !== requirement);
    assert.deepEqual(review(records).blockers, [requirement]);
  });
}

test("production is never eligible for this QA review", () => {
  assert.equal(review(evidence(), { ...binding, environment: "production" }).status, "BLOCKED");
});

test("duplicate, refused, expired and future evidence cannot produce a green review", () => {
  const first = evidence()[0];
  for (const changed of [
    { ...first, result: "refused" as const },
    { ...first, validUntil: now },
    { ...first, verifiedAt: now + 1_000 },
    { ...first, validUntil: Number.NaN },
    { ...first, evidenceReference: " " },
  ]) {
    assert.equal(review([changed, ...evidence().slice(1)]).status, "BLOCKED");
  }
  assert.equal(review([first, ...evidence()]).status, "BLOCKED");
  assert.equal(review(evidence(), binding, Number.NaN).status, "BLOCKED");
});

test("evidence is bound to request, account, Auth project, environment and tenant", () => {
  for (const changed of [
    { ...binding, requestId: "another-request" },
    { ...binding, subjectId: "another-user" },
    { ...binding, authProjectId: "another-auth-project" },
    { ...binding, environment: "production" as const },
    { ...binding, tenantId: "tenant-b" },
  ]) {
    assert.equal(sameRecoveryBinding(binding, changed), false);
    assert.equal(review(evidence().map((record) => ({ ...record, binding: changed }))).status, "BLOCKED");
  }
  assert.equal(sameRecoveryBinding({ ...binding, subjectId: "" }, binding), false);
});

function assisted(overrides: Partial<Parameters<typeof assistedRecoveryReviewEligible>[0]["actor"]> = {}) {
  return assistedRecoveryReviewEligible({
    binding, requestExpiresAt: now + 60_000, now,
    actor: {
      id: "unit-independent-authority", platformAuthority: true, assurance: "aal2",
      reauthenticatedAt: now - 1_000, authProjectId: binding.authProjectId, ...overrides,
    },
  });
}

test("a tenant Admin, AAL1, self-review, wrong project or missing session is insufficient", () => {
  assert.equal(assisted(), true); // Eligibility ONLY; no independent real authority is asserted.
  for (const actor of [
    { platformAuthority: false }, { assurance: "aal1" as const }, { assurance: null },
    { id: binding.subjectId }, { id: null }, { authProjectId: "other-project" },
    { reauthenticatedAt: null }, { reauthenticatedAt: now - 300_001 },
    { reauthenticatedAt: now + 1 }, { reauthenticatedAt: Number.NaN },
  ]) assert.equal(assisted(actor), false);
});

test("an expired request cannot be independently reviewed", () => {
  assert.equal(assistedRecoveryReviewEligible({
    binding, requestExpiresAt: now, now,
    actor: { id: "unit-authority", platformAuthority: true, assurance: "aal2", reauthenticatedAt: now, authProjectId: binding.authProjectId },
  }), false);
});

test("public progress messages are French and unknown/inherited keys are neutral", () => {
  for (const value of ["toString", "constructor", "__proto__", "unknown", ""]) {
    assert.deepEqual(recoveryStatusPresentation(value), recoveryStatusPresentation("suspended"));
  }
  assert.match(recoveryStatusPresentation("reenrollment_required").detail, /suspendu/);
  assert.match(recoveryStatusPresentation("expired").detail, /suspendue/);
  assert.notEqual(recoveryStatusPresentation("completed").title, recoveryStatusPresentation("requested").title);
});

test("review functions do not mutate the submitted evidence or assign privileges", () => {
  const records = evidence();
  const before = JSON.stringify(records);
  review(records);
  assisted();
  assert.equal(JSON.stringify(records), before);
});
