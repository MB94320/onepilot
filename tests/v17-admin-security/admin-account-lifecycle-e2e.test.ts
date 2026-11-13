import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("organization bootstrap always resumes an eligible lifecycle before resolving memberships", () => {
  const page = read("src/app/select-organization/page.tsx");
  const completion = page.indexOf('operation: "COMPLETE_MY_INVITATION"');
  const memberships = page.indexOf('from("organization_members")');
  assert.ok(completion >= 0 && completion < memberships);
  assert.match(page, /cache: "no-store"/);
  assert.match(page, /completionResponse\?\.ok && completionData\?\.status === "complete"/);
  assert.match(page, /\(membershipResult\.data \?\? \[\]\)\.length === 0 && completionIssue/);
});

test("self completion is bounded, definer-backed, idempotent and audits late links", () => {
  const sql = read("supabase/migrations/20260913000200_admin_account_lifecycle_reconciliation.sql");
  for (const token of [
    "SECURITY DEFINER",
    "SET search_path = pg_catalog, public, auth",
    "ADMIN_ACCOUNT_LIFECYCLE_VERIFIED_AUTH_REQUIRED",
    "ADMIN_ACCOUNT_LIFECYCLE_INVITATION_AMBIGUOUS",
    "ADMIN_ACCOUNT_LIFECYCLE_RESOURCE_TENANT_MISMATCH",
    "ADMIN_ACCOUNT_LIFECYCLE_GRANT_TENANT_MISMATCH",
    "account_lifecycle_reconciled",
    "account_lifecycle_linkage_reconciled",
  ]) assert.match(sql, new RegExp(token));
  assert.match(sql, /REVOKE ALL ON FUNCTION[\s\S]*FROM PUBLIC, anon, service_role/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION[\s\S]*TO authenticated/);
  assert.doesNotMatch(sql, /GRANT\s+SELECT\s+ON\s+public\.admin_user_invitations/i);
  assert.doesNotMatch(sql, /profiles\.role\s*=/i);
});

test("Edge self completion delegates invitation discovery to the bounded RPC", () => {
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  const start = edge.indexOf('if (operation === "COMPLETE_MY_INVITATION")');
  const end = edge.indexOf('if (operation === "LIST_USERS")');
  const branch = edge.slice(start, end);
  assert.match(branch, /userClient\.rpc\("reconcile_admin_account_lifecycle"/);
  assert.match(branch, /p_invitation_id:\s*null/);
  assert.doesNotMatch(branch, /admin_user_invitations|serviceClient|adminClient/);
});
