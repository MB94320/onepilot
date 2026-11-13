import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { normalizeCanonicalSubscription } from "../../src/lib/subscription/canonicalSubscription.ts";

const tenantId = "11111111-1111-4111-8111-111111111111";

test("normalizes one active tenant subscription for every UI consumer", () => {
  const subscription = normalizeCanonicalSubscription(tenantId, {
    organization_id: tenantId,
    subscription_id: "22222222-2222-4222-8222-222222222222",
    plan_id: "33333333-3333-4333-8333-333333333333",
    plan_version_id: "44444444-4444-4444-8444-444444444444",
    plan_key: "business-360",
    plan_name: "Business 360",
    plan_version: 2,
    billing_cycle: "monthly",
    billing_status: "active",
    seats_used: 3,
    seats_limit: 15,
    seats_reserved: 0,
    seats_available: 12,
    current_period_start: "2026-09-25T00:00:00Z",
    current_period_end: "2026-10-25T00:00:00Z",
    modules: ["module:projects"],
    billing_source: "manual_admin",
  });

  assert.equal(subscription.tenantId, tenantId);
  assert.equal(subscription.planCode, "business-360");
  assert.equal(subscription.planName, "Business 360");
  assert.equal(subscription.status, "active");
  assert.equal(subscription.billingCycle, "monthly");
  assert.equal(subscription.seatsUsed, 3);
  assert.equal(subscription.seatsAvailable, 12);
  assert.deepEqual(subscription.entitlementSet, ["module:projects"]);
});

test("represents a tenant without subscription without inventing a legacy plan", () => {
  const subscription = normalizeCanonicalSubscription(tenantId, {
    organization_id: tenantId,
    billing_status: "not_configured",
  });
  assert.equal(subscription.planCode, null);
  assert.equal(subscription.planName, null);
  assert.equal(subscription.status, "not_configured");
});

test("preserves supported trial and expired lifecycle states", () => {
  const trial = normalizeCanonicalSubscription(tenantId, {
    plan_key: "pro",
    plan_name: "Pro",
    billing_status: "trialing",
    trial_starts_at: "2026-09-01T00:00:00Z",
    trial_ends_at: "2026-09-16T00:00:00Z",
  });
  const expired = normalizeCanonicalSubscription(tenantId, {
    plan_key: "solo",
    plan_name: "Solo",
    billing_status: "expired",
    subscription_ends_at: "2026-08-31T23:59:59Z",
  });
  assert.equal(trial.status, "trialing");
  assert.equal(trial.trialEnd, "2026-09-16T00:00:00Z");
  assert.equal(expired.status, "expired");
  assert.equal(expired.expiresAt, "2026-08-31T23:59:59Z");
});

test("user menu, Profile and Admin consume the shared canonical subscription client", () => {
  const topbar = readFileSync("src/components/layout/Topbar.tsx", "utf8");
  const profile = readFileSync("src/components/profile/AccountSubscriptionPage.tsx", "utf8");
  const admin = readFileSync("src/components/admin/AdminUsersPage.tsx", "utf8");
  const organizations = readFileSync("src/components/admin/AdministrationModulePage.tsx", "utf8");

  for (const source of [topbar, profile, admin, organizations]) {
    assert.match(source, /fetchCanonicalSubscription/);
  }
  assert.doesNotMatch(topbar, /app_metadata\?\.subscription_plan/);
  assert.doesNotMatch(profile, /metadata\.subscription_plan/);
  assert.doesNotMatch(organizations, /subscription_plan/);
});
