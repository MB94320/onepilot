import assert from "node:assert/strict";
import test from "node:test";
import {
  newRecoveryChallenge, recoveryTiming, revokeQaFixtureFactor,
  type FixtureRecoveryPorts, type FixtureRecoveryRequest,
} from "../../src/lib/auth/mfaRecoveryExecution.ts";

// Port-level unit tests ONLY: no live QA user, token, TOTP or provider deletion.
const deployment = { kind: "qa" as const, databaseName: "p6one_business_completion_20261012a", authUrl: "http://127.0.0.1:56430" };
const now = Date.parse("2026-10-21T15:00:00Z");
const request: FixtureRecoveryRequest = {
  binding: { requestId: "unit-request", environment: "qa", authProjectId: deployment.databaseName, subjectId: "unit-fixture", tenantId: "unit-tenant-a" },
  targetKind: "fixture", factorId: "unit-old-factor", notifiedAt: now - 300_000,
  challengeIssuedAt: now, challengeExpiresAt: now + 600_000,
};
function harness() {
  const events: string[] = [];
  const challenge = newRecoveryChallenge();
  let consumed = false;
  const ports: FixtureRecoveryPorts = {
    now: () => now,
    verifyFixtureAndApproval: async () => { events.push("approval"); },
    quarantine: {
      enforce: async () => { events.push("quarantine"); },
      assertAllBusinessPathsDenied: async () => { events.push("denied"); },
    },
    challenge: { claim: async (_request, digest) => {
      if (consumed || digest !== challenge.digest) return false;
      consumed = true; events.push("claim"); return true;
    } },
    audit: { append: async (_binding, event) => { events.push(event); } },
    auth: {
      deleteFactor: async (subjectId, factorId) => {
        assert.equal(subjectId, request.binding.subjectId); assert.equal(factorId, request.factorId); events.push("delete");
      },
      assertFactorAbsent: async () => { events.push("absent"); },
      revokeSessions: async () => { events.push("sessions"); },
    },
  };
  return { events, challenge, ports, run: (target = request) => revokeQaFixtureFactor(deployment, target, challenge.value, ports) };
}

test("QA delay is five minutes; production cannot inherit QA timing", () => {
  assert.equal(recoveryTiming(deployment).securityDelayMs, 300_000);
  assert.equal(recoveryTiming({ ...deployment, kind: "production" }).securityDelayMs, 86_400_000);
  assert.equal(recoveryTiming(deployment).challengeLifetimeMs, 600_000);
  for (const changed of [
    { ...deployment, databaseName: "other-db" }, { ...deployment, authUrl: "https://remote.example" },
    { ...deployment, authUrl: "http://localhost:3000" }, { ...deployment, authUrl: "http://localhost:56430?qa=true" },
    { ...deployment, authUrl: "http://localhost:56430/auth/v1" },
  ]) assert.throws(() => recoveryTiming(changed));
});

test("Founder is categorically refused before any port call", async () => {
  const h = harness();
  await assert.rejects(h.run({ ...request, targetKind: "founder" }), /FIXTURE_ONLY/);
  assert.deepEqual(h.events, []);
});

test("approved port sequence leaves access quarantined for required reenrollment", async () => {
  const h = harness();
  assert.equal(await h.run(), "REENROLLMENT_REQUIRED");
  assert.deepEqual(h.events, ["approval", "claim", "quarantine", "denied", "approval", "denied", "REVOCATION_INTENT", "delete", "absent", "sessions", "denied", "FACTOR_REVOCATION_CONFIRMED"]);
});

test("missing real quarantine stops the operation before deletion", async () => {
  const h = harness();
  h.ports.quarantine.assertAllBusinessPathsDenied = async () => { throw new Error("test: direct REST remains open"); };
  await assert.rejects(h.run());
  assert.equal(h.events.includes("delete"), false);
  assert.equal(h.events.includes("claim"), true);
});

test("approval refusal stops all effects, including self/cross-tenant refusal from trusted adapter", async () => {
  const h = harness();
  h.ports.verifyFixtureAndApproval = async () => { throw new Error("test: authority denied"); };
  await assert.rejects(h.run());
  assert.deepEqual(h.events, []);
});

test("early, expired, future or overlong challenge is denied before any port call", async () => {
  for (const changed of [
    { ...request, notifiedAt: now - 299_999 }, { ...request, challengeExpiresAt: now },
    { ...request, challengeIssuedAt: now + 1 }, { ...request, challengeExpiresAt: now + 600_001 },
    { ...request, notifiedAt: Number.NaN },
  ]) {
    const h = harness(); await assert.rejects(h.run(changed), /RECOVERY_WINDOW_DENIED/); assert.deepEqual(h.events, []);
  }
});

test("expired approval after claim and audit failure never call factor deletion", async () => {
  const h = harness();
  let count = 0;
  h.ports.verifyFixtureAndApproval = async () => { if (++count === 2) throw new Error("test: approval revoked"); };
  await assert.rejects(h.run()); assert.equal(h.events.includes("delete"), false);
  const audit = harness();
  audit.ports.audit.append = async () => { throw new Error("test: audit unavailable"); };
  await assert.rejects(audit.run()); assert.equal(audit.events.includes("delete"), false);
});

test("concurrent/replayed challenges have one winner with an atomic claim port", async () => {
  const h = harness();
  const results = await Promise.allSettled([h.run(), h.run()]);
  assert.equal(results.filter((value) => value.status === "fulfilled").length, 1);
  assert.equal(h.events.filter((value) => value === "delete").length, 1);
  const quarantines = h.events.filter((value) => value === "quarantine").length;
  await assert.rejects(h.run(), /CHALLENGE_DENIED/);
  assert.equal(h.events.filter((value) => value === "quarantine").length, quarantines);
});

test("provider timeout after possible deletion requires reconciliation, no retry/access release", async () => {
  const h = harness();
  let attempts = 0;
  h.ports.auth.deleteFactor = async () => { attempts++; throw new Error("test sensitive provider detail"); };
  await assert.rejects(h.run(), (error: unknown) => error instanceof Error && error.message === "RECOVERY_RECONCILIATION_REQUIRED");
  assert.equal(attempts, 1);
  assert.equal(h.events.at(-1), "RECONCILIATION_REQUIRED");
  await assert.rejects(h.run(), /CHALLENGE_DENIED/);
});

test("production execution and cross-environment binding are denied", async () => {
  const h = harness();
  await assert.rejects(revokeQaFixtureFactor({ ...deployment, kind: "production" }, request, h.challenge.value, h.ports), /FIXTURE_ONLY/);
  await assert.rejects(h.run({ ...request, binding: { ...request.binding, authProjectId: "another-project" } }), /FIXTURE_ONLY/);
  assert.deepEqual(h.events, []);
});

test("generated challenge is strong random material; audit contains no raw value", async () => {
  const h = harness();
  assert.equal(Buffer.from(h.challenge.value, "base64url").length, 32);
  assert.match(h.challenge.digest, /^[0-9a-f]{64}$/);
  assert.notEqual(h.challenge.value, newRecoveryChallenge().value);
  await h.run();
  assert.equal(JSON.stringify(h.events).includes(h.challenge.value), false);
});
