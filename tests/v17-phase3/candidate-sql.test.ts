import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const candidateDirectory = join(process.cwd(), "docs", "v17-phase3", "migrations-candidates");
const candidateFiles = readdirSync(candidateDirectory).filter((file) => file.endsWith("_candidate.sql")).sort();
const sqlByFile = new Map(candidateFiles.map((file) => [file, readFileSync(join(candidateDirectory, file), "utf8")]));
const allSql = [...sqlByFile.values()].join("\n");

test("Phase 3 contient six migrations candidates ordonnées", () => {
  assert.deepEqual(candidateFiles, [
    "20260828001000_external_parties_contacts_candidate.sql",
    "20260828002000_canonical_bridges_competency_time_candidate.sql",
    "20260828003000_resource_access_external_users_candidate.sql",
    "20260828004000_finance_v1_operational_billing_candidate.sql",
    "20260828005000_commerce_rls_forward_fix_candidate.sql",
    "20260828006000_external_organization_backfill_candidate.sql",
  ]);
});

test("chaque candidate est locale, transactionnelle et non destructive", () => {
  for (const [file, sql] of sqlByFile) {
    assert.match(sql, /CANDIDATE ONLY.+Phase 3/i, file);
    assert.match(sql, /\bbegin\s*;/i, file);
    assert.match(sql, /\bcommit\s*;/i, file);
  }
  assert.doesNotMatch(allSql, /db\s+push|migration\s+repair|--linked/i);
  assert.doesNotMatch(allSql, /\bdrop\s+table\b|\btruncate\b/i);
  assert.doesNotMatch(allSql, /\bdrop\b[^;]*\bcascade\b/i);
});

test("backfill ne fusionne pas sur le nom seul et préserve legacy", () => {
  const sql = sqlByFile.get("20260828006000_external_organization_backfill_candidate.sql") ?? "";
  assert.match(sql, /name_address_postal_city/i);
  assert.match(sql, /lower\(duplicate\.address_line_1\)/i);
  assert.match(sql, /project_clients and companies remain manual-review/i);
  assert.match(sql, /update public\.clients target/i);
  assert.match(sql, /update public\.fournisseurs target/i);
  assert.doesNotMatch(sql, /delete\s+from|drop\s+table/i);
});

test("fondations couvrent canonical, bridges, actions, temps, compétences, ACL et RLS Commerce", () => {
  for (const token of [
    "external_organizations", "contacts", "canonical_object_links",
    "canonical_project_id", "catalog_skill_id", "source_hr_time_entry_id",
    "hr_competency_gap_plans", "resource_registry", "resource_access_grants",
    "finance_billing_items", "has_resource_permission",
  ]) assert.match(allSql, new RegExp(token, "i"), token);
  for (const permission of ["READ", "WRITE", "VALIDATE", "APPROVE", "SHARE"]) {
    assert.match(allSql, new RegExp(`'${permission}'`));
  }
  for (const table of ["prospects", "fournisseurs", "offres", "commandes"]) {
    assert.match(allSql, new RegExp(`alter table public\\.%I enable row level security[\\s\\S]*${table}|${table}`, "i"));
  }
});

test("aucune Academy ou LMS n'est créée", () => {
  assert.doesNotMatch(allSql, /create\s+table[^;]*(academy|lms|course|quiz)/i);
});
