import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const docs = path.join(root, "docs/v17-superadmin-s1");
const ddl = readFileSync(path.join(docs, "V17_SUPERADMIN_FOUNDATION_DDL_CANDIDATE.sql"), "utf8");
const activation = readFileSync(path.join(docs, "V17_SUPERADMIN_FOUNDER_ACTIVATION_CANDIDATE.sql"), "utf8");

test("foundation stays outside the active migration chain and contains the three required objects", () => {
  assert.match(ddl, /CANDIDATE ONLY/i);
  assert.match(ddl, /CREATE TABLE public\.platform_superadmins/i);
  assert.match(ddl, /CREATE TABLE public\.authorization_audit_logs/i);
  assert.match(ddl, /CREATE FUNCTION public\.is_platform_superadmin\(\)/i);
});

test("RPC derives only auth.uid and denies null/inactive windows", () => {
  assert.match(ddl, /auth\.uid\(\) IS NOT NULL/i);
  assert.match(ddl, /platform_admin\.user_id = auth\.uid\(\)/i);
  assert.match(ddl, /starts_at <= statement_timestamp\(\)/i);
  assert.match(ddl, /ends_at IS NULL OR platform_admin\.ends_at > statement_timestamp\(\)/i);
  assert.match(ddl, /suspended_at IS NULL/i);
  assert.match(ddl, /revoked_at IS NULL/i);
  assert.doesNotMatch(ddl, /is_platform_superadmin\s*\([^)]*(user|target)/i);
});

test("foundation is deny-by-default, audited, and protected from broad remote defaults", () => {
  assert.match(ddl, /ENABLE ROW LEVEL SECURITY/gi);
  assert.match(ddl, /FORCE ROW LEVEL SECURITY/gi);
  assert.match(ddl, /REVOKE ALL ON TABLE public\.platform_superadmins[\s\S]*PUBLIC, anon, authenticated, service_role/i);
  assert.match(ddl, /prevent_authorization_audit_mutation/i);
  assert.doesNotMatch(ddl, /USING\s*\(\s*true\s*\)|WITH CHECK\s*\(\s*true\s*\)/i);
  assert.doesNotMatch(ddl, /GRANT\s+.*platform_superadmins.*authenticated/i);
});

test("governance requires a distinct approver and terminal revocation", () => {
  assert.match(ddl, /approved_by <> user_id/i);
  assert.match(ddl, /REVOCATION_IS_TERMINAL/i);
  assert.match(activation, /DISTINCT_APPROVER_REQUIRED/i);
  assert.doesNotMatch(activation, /ON CONFLICT|UPSERT/i);
});

test("activation and rollback are parameterized and provenance-bound", () => {
  for (const token of [":'founder_uid'", ":'approved_by'", ":'activation_reason'", ":'activation_t0'"]) {
    assert.ok(activation.includes(token), token);
  }
  assert.match(activation, /created_at = :'activation_t0'::timestamptz/i);
  assert.match(activation, /reason = :'activation_reason'/i);
  assert.doesNotMatch(activation, /@[A-Za-z0-9.-]+|eyJ[A-Za-z0-9_-]+\./i);
});

test("candidate contains no remote mutation command or active migration path", () => {
  const combined = `${ddl}\n${activation}`;
  assert.doesNotMatch(combined, /supabase\s+db\s+push|--linked|service[_-]?role[_-]?key|password\s*=/i);
});
