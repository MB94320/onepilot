import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const candidateDirectory = path.join(repositoryRoot, "docs/v16-security/phase1a5/candidates");
const expectedFiles = [
  "001_drop_profiles_password.sql",
  "010_membership_role_helpers.sql",
  "020_organizations_clients_rls.sql",
  "030_replace_29_hr_universal_policies.sql",
  "040_hr_rpc_v2.sql",
  "050_platform_access_grants.sql",
];

const readCandidate = (name: string) => readFileSync(path.join(candidateDirectory, name), "utf8");

test("la zone Phase 1A.5 contient exactement les six migrations P0 candidates", () => {
  assert.deepEqual(readdirSync(candidateDirectory).sort(), expectedFiles);
});

test("chaque SQL reste explicitement candidat et transactionnel", () => {
  for (const name of expectedFiles) {
    const sql = readCandidate(name);
    assert.match(sql, /CANDIDATE ONLY/i);
    assert.match(sql, /BEGIN;/i);
    assert.match(sql, /COMMIT;/i);
  }
});

test("la suppression de profiles.password n’utilise jamais CASCADE", () => {
  const sql = readCandidate("001_drop_profiles_password.sql");
  assert.match(sql, /DROP COLUMN password/i);
  assert.doesNotMatch(sql, /DROP COLUMN\s+password\s+CASCADE/i);
});

test("le superadmin est séparé de profiles et limité dans le temps", () => {
  const sql = readCandidate("010_membership_role_helpers.sql");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.platform_superadmins/i);
  assert.match(sql, /revoked_at/i);
  assert.match(sql, /ends_at/i);
  assert.doesNotMatch(sql, /profiles[\s\S]{0,80}Super Admin/i);
  assert.doesNotMatch(sql, /email\s*=/i);
});

test("organizations et clients activent leur RLS candidate", () => {
  const sql = readCandidate("020_organizations_clients_rls.sql");
  assert.match(sql, /ALTER TABLE public\.organizations ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /ALTER TABLE public\.clients ENABLE ROW LEVEL SECURITY/i);
});

test("le remplacement RH retire les policies universelles", () => {
  const sql = readCandidate("030_replace_29_hr_universal_policies.sql");
  assert.doesNotMatch(sql, /USING\s*\(\s*true\s*\)/i);
  assert.doesNotMatch(sql, /WITH CHECK\s*\(\s*true\s*\)/i);
});

test("la RPC RH v2 dérive l’acteur de auth.uid", () => {
  const sql = readCandidate("040_hr_rpc_v2.sql");
  assert.match(sql, /auth\.uid\(\)/i);
  assert.match(sql, /SECURITY DEFINER/i);
});

test("platform_access_grants couvre les dix actions et priorise deny", () => {
  const sql = readCandidate("050_platform_access_grants.sql");
  for (const action of ["view", "create", "edit", "validate", "reject", "cancel", "archive", "export", "admin", "share"]) {
    assert.match(sql, new RegExp(`'${action}'`, "i"));
  }
  assert.ok(sql.indexOf("IF matching_deny") < sql.indexOf("RETURN matching_allow"));
  assert.match(sql, /RETURN matching_allow/i);
  assert.match(sql, /CREATE TRIGGER normalize_platform_access_grant_actions/i);
  assert.match(sql, /jsonb_each\(grant_row\.permission_matrix\)/i);
});
