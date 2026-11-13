import assert from "node:assert/strict";
import test from "node:test";
import { membershipProfiles } from "../../src/lib/admin/membershipProfiles.ts";

test("Admin preserves authorized memberships when profile lookup is unavailable", () => {
  const rows = membershipProfiles([{ user_id: "member-a", organization_id: "org-a", role: "owner", status: "active", created_at: "2026-01-01" }], []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].role, "owner");
  assert.equal(rows[0].email, null);
  assert.equal(rows[0].profile_available, false);
  assert.equal(rows[0].name, "Identité non accessible");
});

test("Admin profile enrichment cannot add users from outside the scoped memberships", () => {
  const rows = membershipProfiles([{ user_id: "member-a", organization_id: "org-a", role: "reader", status: "suspended", created_at: "2026-01-01" }], [
    { id: "member-b", full_name: "Another tenant", email: "synthetic@example.invalid", created_at: "2026-01-01", updated_at: "2026-01-01" },
  ]);
  assert.deepEqual(rows.map((row) => row.id), ["member-a"]);
  assert.equal(rows[0].status, "suspended");
  assert.equal(rows[0].role, "reader");
});
