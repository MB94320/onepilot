import assert from "node:assert/strict";
import test from "node:test";

import {
  beginTotpEnrollment,
  loadMfaOverview,
  mfaErrorMessage,
  MfaFlowError,
  removeMfaFactor,
  verifyTotpEnrollment,
  type MfaApi,
  type MfaFactor,
} from "../../src/lib/auth/mfaFlow.ts";

const factor: MfaFactor = {
  id: "factor-test",
  factor_type: "totp",
  friendly_name: "ONEPILOT Authenticator",
  status: "verified",
  created_at: "2026-09-10T08:00:00.000Z",
  updated_at: "2026-09-10T08:00:00.000Z",
};

function makeApi(overrides: Partial<MfaApi> = {}): MfaApi {
  return {
    listFactors: async () => ({ data: { all: [] }, error: null }),
    enroll: async () => ({ data: { id: "factor-test", type: "totp", totp: { qr_code: "data:image/svg+xml;utf-8,safe-test", secret: "TESTONLY", uri: "test-only" } }, error: null }),
    challenge: async () => ({ data: { id: "challenge-test", type: "totp", expires_at: 1_800_000_000 }, error: null }),
    verify: async () => ({ data: {}, error: null }),
    unenroll: async ({ factorId }) => ({ data: { id: factorId }, error: null }),
    getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: "aal1", nextLevel: "aal1", currentAuthenticationMethods: [] }, error: null }),
    ...overrides,
  };
}

test("no factor produces the setup-ready overview", async () => {
  const overview = await loadMfaOverview(makeApi());
  assert.equal(overview.verifiedFactors.length, 0);
  assert.equal(overview.unverifiedFactors.length, 0);
  assert.equal(overview.currentLevel, "aal1");
});

test("enrollment uses Supabase enroll then challenge", async () => {
  const calls: string[] = [];
  const enrollment = await beginTotpEnrollment(makeApi({
    enroll: async (params) => {
      calls.push(`enroll:${params.factorType}:${params.issuer}`);
      return { data: { id: "factor-test", type: "totp", totp: { qr_code: "qr-test", secret: "secret-test", uri: "uri-test" } }, error: null };
    },
    challenge: async ({ factorId }) => {
      calls.push(`challenge:${factorId}`);
      return { data: { id: "challenge-test", type: "totp", expires_at: 1_800_000_000 }, error: null };
    },
  }));
  assert.deepEqual(calls, ["enroll:totp:ONEPILOT", "challenge:factor-test"]);
  assert.equal(enrollment.factorId, "factor-test");
  assert.equal(enrollment.challengeId, "challenge-test");
  assert.equal(enrollment.qrCode, "qr-test");
});

test("verification accepts six digits, refreshes factors, and requires AAL2", async () => {
  const calls: string[] = [];
  const api = makeApi({
    verify: async ({ code }) => { calls.push(`verify:${code}`); return { data: {}, error: null }; },
    listFactors: async () => { calls.push("list"); return { data: { all: [factor] }, error: null }; },
    getAuthenticatorAssuranceLevel: async () => { calls.push("aal"); return { data: { currentLevel: "aal2", nextLevel: "aal2", currentAuthenticationMethods: [] }, error: null }; },
  });
  const overview = await verifyTotpEnrollment(api, { factorId: "factor-test", challengeId: "challenge-test", challengeExpiresAt: 1_800_000_000, qrCode: "qr-test", secret: "secret-test" }, " 123456 ");
  assert.deepEqual(calls, ["verify:123456", "list", "aal"]);
  assert.equal(overview.currentLevel, "aal2");
  assert.equal(overview.verifiedFactors.length, 1);
});

test("invalid code is rejected before the API is called", async () => {
  let verifyCalled = false;
  const api = makeApi({ verify: async () => { verifyCalled = true; return { data: {}, error: null }; } });
  await assert.rejects(
    verifyTotpEnrollment(api, { factorId: "factor-test", challengeId: "challenge-test", challengeExpiresAt: 1_800_000_000, qrCode: "qr-test", secret: "secret-test" }, "123"),
    (error) => error instanceof MfaFlowError && error.code === "MFA_CODE_FORMAT",
  );
  assert.equal(verifyCalled, false);
});

test("verified factor produces active-state data", async () => {
  const overview = await loadMfaOverview(makeApi({ listFactors: async () => ({ data: { all: [factor] }, error: null }) }));
  assert.equal(overview.verifiedFactors[0]?.status, "verified");
  assert.equal(overview.unverifiedFactors.length, 0);
});

test("remove delegates to Supabase unenroll and refreshes state", async () => {
  const calls: string[] = [];
  const overview = await removeMfaFactor(makeApi({
    unenroll: async ({ factorId }) => { calls.push(`remove:${factorId}`); return { data: { id: factorId }, error: null }; },
    listFactors: async () => { calls.push("list"); return { data: { all: [] }, error: null }; },
    getAuthenticatorAssuranceLevel: async () => { calls.push("aal"); return { data: { currentLevel: "aal1", nextLevel: "aal1", currentAuthenticationMethods: [] }, error: null }; },
  }), factor.id);
  assert.deepEqual(calls, ["remove:factor-test", "list", "aal"]);
  assert.equal(overview.factors.length, 0);
});

test("verification failure and operational errors are converted to safe messages", async () => {
  const expired = mfaErrorMessage(new Error("challenge expired"));
  const network = mfaErrorMessage(new Error("network fetch failed"));
  const invalid = mfaErrorMessage(new Error("invalid TOTP code"));
  assert.match(expired, /expiré/);
  assert.match(network, /inaccessible/);
  assert.match(invalid, /invalide/);
  assert.doesNotMatch(invalid, /invalid TOTP code/);
});

