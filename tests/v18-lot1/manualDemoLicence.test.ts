import assert from "node:assert/strict";
import test from "node:test";
import {
  assignableManualLicenceVersion,
  manualDemoLicenceEnvironment,
  manualLicenceTargets,
  manualLicenceActions,
  manualLicenceExtension,
  manualLicenceLifecycleIds,
  missingSubscriptionCapacity,
  validManualLicence,
} from "../../src/lib/subscription/manualDemoLicence.ts";

const now = Date.parse("2026-12-03T13:00:00Z");
const base = {
  status: "trialing", cycle: "manual", startsAt: "2026-12-03",
  endsAt: "2026-12-04", renewsAt: "", reason: "Synthetic pilot licence",
};

test("a current manual pilot or complimentary licence requires a reason and a future UTC expiry", () => {
  assert.equal(validManualLicence(base, now), true);
  assert.equal(validManualLicence({ ...base, status: "active" }, now), true);
  for (const patch of [
    { status: "past_due" }, { cycle: "monthly" }, { renewsAt: "2026-12-04" },
    { startsAt: "2026-12-04" }, { endsAt: "" }, { endsAt: "2026-12-03" }, { reason: "short" },
  ]) assert.equal(validManualLicence({ ...base, ...patch }, now), false);
  assert.equal(validManualLicence(base, Date.parse("2026-12-04T00:00:00Z")), false);
});

test("only effective versions of active plans are offered", () => {
  const active = { effective_from: "2026-12-03", effective_to: null };
  assert.equal(assignableManualLicenceVersion("active", active, now), true);
  assert.equal(assignableManualLicenceVersion("active", null, now), false);
  assert.equal(assignableManualLicenceVersion("inactive", active, now), false);
  assert.equal(assignableManualLicenceVersion("active", { ...active, effective_to: "2026-12-03" }, now), false);
  assert.equal(assignableManualLicenceVersion("active", { ...active, effective_from: "2026-12-04" }, now), false);
});

test("assignment distinguishes verified tenants, denied tenants, missing RPC and unavailable responses", () => {
  assert.deepEqual(manualLicenceTargets({ data: ["tenant-a"], error: null }), { state: "available", ids: ["tenant-a"] });
  assert.equal(manualLicenceTargets({ data: [], error: null }).state, "restricted");
  assert.equal(manualLicenceTargets({ data: null, error: { code: "PGRST202", message: "Missing public.p6_admin_manual_subscription_targets" } }).state, "not_deployed");
  assert.equal(manualLicenceTargets({ data: null, error: { code: "42501", message: "permission denied" } }).state, "unavailable");
  assert.equal(manualLicenceTargets({ data: ["tenant-a", null], error: null }).state, "unavailable");
});

test("only the hosted DEMO tolerates a known missing historical capacity projection", () => {
  assert.equal(manualDemoLicenceEnvironment("https://rstazhtzkfftspusooqc.supabase.co"), true);
  assert.equal(manualDemoLicenceEnvironment("https://other.supabase.co"), false);
  assert.equal(missingSubscriptionCapacity({ code: "PGRST205", message: "Missing table public.organization_admin_capacity" }), true);
  assert.equal(missingSubscriptionCapacity({ code: "42501", message: "permission denied on organization_admin_capacity" }), false);
});
test("the lifecycle menu requires a verified current subscription and respects time and status", () => {
  const row = { id: "licence-a", status: "trialing", ends_at: "2026-12-04T00:00:00Z" };
  assert.deepEqual(manualLicenceActions(row, [], now), []);
  assert.deepEqual(manualLicenceActions(row, ["licence-a"], now), ["extend", "suspend", "revoke"]);
  assert.deepEqual(manualLicenceActions({ ...row, status: "suspended" }, ["licence-a"], now), ["reactivate", "revoke"]);
  assert.deepEqual(manualLicenceActions({ ...row, status: "cancelled" }, ["licence-a"], now), []);
  assert.deepEqual(manualLicenceActions(row, ["licence-a"], Date.parse(row.ends_at)), ["revoke"]);
  assert.deepEqual(manualLicenceLifecycleIds({ data: ["licence-a"], error: { code: "PGRST202" } }), []);
  assert.deepEqual(manualLicenceLifecycleIds({ data: ["licence-a", null], error: null }), []);
  assert.deepEqual(manualLicenceLifecycleIds({ data: ["licence-a"], error: null }), ["licence-a"]);
});

test("extension requires a valid UTC date after the exact previous deadline", () => {
  assert.equal(manualLicenceExtension("2026-12-04", "2026-12-04T12:00:00Z"), null);
  assert.equal(manualLicenceExtension("2026-12-05", "2026-12-04T12:00:00Z"), "2026-12-05T00:00:00.000Z");
  assert.equal(manualLicenceExtension("2026-02-31", "2026-02-01T00:00:00Z"), null);
  assert.equal(manualLicenceExtension("2026-12-05", null), null);
});
