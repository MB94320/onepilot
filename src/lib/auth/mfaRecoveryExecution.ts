import { createHash, randomBytes } from "node:crypto";
import type { RecoveryBinding } from "./mfaRecoveryReview.ts";

/** Server-only orchestration port. Not imported by any route or client bundle.
 * No production bootstrap executor is enabled. Missing adapters must fail closed.
 */
const QA_DATABASE = "p6one_business_completion_20261012a";
const MINUTE = 60_000;

export type RecoveryDeployment = Readonly<{
  // Trusted deployment configuration, NEVER body/query/header supplied by a user.
  kind: "qa" | "production";
  databaseName: string;
  authUrl: string;
}>;

export class RecoveryExecutionDenied extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}

export function recoveryTiming(deployment: RecoveryDeployment) {
  if (deployment.kind === "production") {
    return { securityDelayMs: 24 * 60 * MINUTE, challengeLifetimeMs: 10 * MINUTE, reenrollmentLifetimeMs: 15 * MINUTE } as const;
  }
  const url = new URL(deployment.authUrl);
  if (deployment.kind !== "qa" || deployment.databaseName !== QA_DATABASE
    || url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname)
    || url.port !== "56430" || url.username || url.password || url.search || url.hash
    || (url.pathname !== "/" && url.pathname !== "")) {
    throw new RecoveryExecutionDenied("QA_DEPLOYMENT_MISMATCH");
  }
  return { securityDelayMs: 5 * MINUTE, challengeLifetimeMs: 10 * MINUTE, reenrollmentLifetimeMs: 15 * MINUTE } as const;
}

export function newRecoveryChallenge() {
  const value = randomBytes(32).toString("base64url");
  // Deliver `value` only to the verified requester over the controlled channel.
  // Persist only digest; never return/log the value in an audit or URL.
  return { value, digest: createHash("sha256").update(value).digest("hex") };
}

export type FixtureRecoveryRequest = Readonly<{
  binding: RecoveryBinding;
  targetKind: "fixture" | "founder";
  factorId: string;
  notifiedAt: number;
  challengeIssuedAt: number;
  challengeExpiresAt: number;
}>;

type AuditEvent = "REVOCATION_INTENT" | "FACTOR_REVOCATION_CONFIRMED" | "RECONCILIATION_REQUIRED";

export interface FixtureRecoveryPorts {
  now(): number;
  /** Re-read canonical QA target and independently verified operator approval.
   * Must reject Founder/NOVA, wrong account/environment and self-approval.
   * No browser-supplied boolean is acceptable as proof of authorization.
   */
  verifyFixtureAndApproval(request: FixtureRecoveryRequest): Promise<void>;
  quarantine: {
    /** Persistent protection, not a UI flag; never lifted by this executor. */
    enforce(binding: RecoveryBinding): Promise<void>;
    /** Real negative probes across SSR/API/RPC/REST and existing tokens. */
    assertAllBusinessPathsDenied(binding: RecoveryBinding): Promise<void>;
  };
  challenge: {
    /** Durable, atomic compare-and-consume with binding, digest and server time.
     * Exactly one winner under concurrency. Returns false for replay/expiry.
     * Request is loaded from the server ledger, never from an HTTP payload.
     */
    claim(request: FixtureRecoveryRequest, digest: string, now: number): Promise<boolean>;
  };
  audit: {
    /** Private append-only ledger; allowlisted event data only. */
    append(binding: RecoveryBinding, event: AuditEvent): Promise<void>;
  };
  auth: {
    /** Official provider admin operation only; no direct auth-table mutation. */
    deleteFactor(subjectId: string, factorId: string): Promise<void>;
    assertFactorAbsent(subjectId: string, factorId: string): Promise<void>;
    revokeSessions(subjectId: string): Promise<void>;
  };
}

/** Fixture executor deliberately cannot target the Founder, even with valid ports.
 * It remains UNWIRED until real approval/store/quarantine/Auth adapters are ready.
 * A unit mock of a port is not a passed QA security or provider operation.
 */
export async function revokeQaFixtureFactor(
  deployment: RecoveryDeployment,
  request: FixtureRecoveryRequest,
  challengeValue: string,
  ports: FixtureRecoveryPorts,
): Promise<"REENROLLMENT_REQUIRED"> {
  const timing = recoveryTiming(deployment);
  if (deployment.kind !== "qa" || request.binding.environment !== "qa"
    || request.binding.authProjectId !== deployment.databaseName
    || request.targetKind !== "fixture") throw new RecoveryExecutionDenied("FIXTURE_ONLY");
  if (![request.binding.requestId, request.binding.subjectId, request.factorId].every((value) => value.trim())) {
    throw new RecoveryExecutionDenied("INVALID_REQUEST");
  }
  const assertWindow = () => {
    const now = ports.now();
    if (![now, request.notifiedAt, request.challengeIssuedAt, request.challengeExpiresAt].every(Number.isFinite)
      || request.notifiedAt > now || now - request.notifiedAt < timing.securityDelayMs
      || request.challengeIssuedAt < request.notifiedAt + timing.securityDelayMs
      || request.challengeIssuedAt > now || request.challengeExpiresAt <= now
      || request.challengeExpiresAt <= request.challengeIssuedAt
      || request.challengeExpiresAt - request.challengeIssuedAt > timing.challengeLifetimeMs) {
      throw new RecoveryExecutionDenied("RECOVERY_WINDOW_DENIED");
    }
    return now;
  };
  assertWindow();
  if (!/^[A-Za-z0-9_-]{43}$/.test(challengeValue)) throw new RecoveryExecutionDenied("CHALLENGE_DENIED");
  await ports.verifyFixtureAndApproval(request);
  const digest = createHash("sha256").update(challengeValue).digest("hex");
  const claimed = await ports.challenge.claim(request, digest, assertWindow());
  if (!claimed) throw new RecoveryExecutionDenied("CHALLENGE_DENIED");
  // Claim before changing quarantine: replay must not re-lock a recovered user.
  await ports.quarantine.enforce(request.binding);
  await ports.quarantine.assertAllBusinessPathsDenied(request.binding);
  // Recheck after the claim: expiry/approval changes must not open a delete window.
  assertWindow();
  await ports.verifyFixtureAndApproval(request);
  await ports.quarantine.assertAllBusinessPathsDenied(request.binding);
  await ports.audit.append(request.binding, "REVOCATION_INTENT");
  assertWindow();
  try {
    await ports.auth.deleteFactor(request.binding.subjectId, request.factorId);
    await ports.auth.assertFactorAbsent(request.binding.subjectId, request.factorId);
    await ports.auth.revokeSessions(request.binding.subjectId);
    await ports.quarantine.assertAllBusinessPathsDenied(request.binding);
    await ports.audit.append(request.binding, "FACTOR_REVOCATION_CONFIRMED");
    // This is NOT success/access restored. Provider verification of a NEW factor,
    // permission comparison and durable completion are required before release.
    return "REENROLLMENT_REQUIRED";
  } catch {
    // No automatic retry or release after an uncertain provider effect. Never
    // journal raw provider errors, credentials, factors or challenge contents.
    try { await ports.audit.append(request.binding, "RECONCILIATION_REQUIRED"); } catch { /* Quarantine remains enforced. */ }
    throw new RecoveryExecutionDenied("RECOVERY_RECONCILIATION_REQUIRED");
  }
}
