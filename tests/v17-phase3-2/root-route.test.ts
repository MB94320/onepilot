import assert from "node:assert/strict";
import test from "node:test";

import { decideRootDestination } from "../../src/lib/server/auth/rootRoute.ts";

test("root sends an anonymous visitor to login", () => {
  assert.equal(decideRootDestination({ authenticated: false, memberships: [] }), "/login");
});

test("root sends a session without an active organization to selection", () => {
  assert.equal(decideRootDestination({ authenticated: true, memberships: [] }), "/select-organization");
  assert.equal(decideRootDestination({ authenticated: true, memberships: [{ organizationId: "org-a", status: "suspended" }] }), "/select-organization");
});

test("root sends a single active organization to its dashboard", () => {
  assert.equal(decideRootDestination({ authenticated: true, memberships: [{ organizationId: "org-a", organizationSlug: "tenant-a", status: "active" }] }), "/tenant-a/dashboard");
});

test("root keeps multiple organizations behind explicit selection", () => {
  assert.equal(decideRootDestination({ authenticated: true, memberships: [
    { organizationId: "org-a", organizationSlug: "tenant-a" },
    { organizationId: "org-b", organizationSlug: "tenant-b" },
  ] }), "/select-organization");
});
