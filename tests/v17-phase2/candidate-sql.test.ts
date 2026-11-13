import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const candidateDirectory = join(
  process.cwd(),
  "docs",
  "v17-phase2",
  "migrations-candidates",
);

const candidateFiles = readdirSync(candidateDirectory)
  .filter((file) => file.endsWith("_candidate.sql"))
  .sort();

const sqlByFile = new Map(candidateFiles.map((file) => [
  file,
  readFileSync(join(candidateDirectory, file), "utf8"),
]));
const allSql = [...sqlByFile.values()].join("\n");

test("la Phase 2 contient exactement cinq migrations candidates ordonnées", () => {
  assert.deepEqual(candidateFiles, [
    "20260828001000_external_parties_contacts_candidate.sql",
    "20260828002000_canonical_bridges_competency_time_candidate.sql",
    "20260828003000_resource_access_external_users_candidate.sql",
    "20260828004000_finance_v1_operational_billing_candidate.sql",
    "20260828005000_commerce_rls_forward_fix_candidate.sql",
  ]);
});

test("chaque candidate est explicitement locale et transactionnelle", () => {
  for (const [file, sql] of sqlByFile) {
    assert.match(sql, /CANDIDATE ONLY/i, file);
    assert.match(sql, /\bbegin\s*;/i, file);
    assert.match(sql, /\bcommit\s*;/i, file);
  }
});

test("aucune candidate ne contient une opération distante ou destructive de table", () => {
  assert.doesNotMatch(allSql, /db\s+push|migration\s+repair|--linked/i);
  assert.doesNotMatch(allSql, /\bdrop\s+table\b|\btruncate\b/i);
  assert.doesNotMatch(allSql, /\bdrop\b[^;]*\bcascade\b/i);
});

test("les fondations Tiers, Contacts, ACL, Finance et Compétences sont présentes", () => {
  for (const table of [
    "external_organizations",
    "external_organization_roles",
    "contacts",
    "hr_competency_gap_plans",
    "resource_registry",
    "external_user_invitations",
    "resource_access_grants",
    "finance_billing_items",
    "finance_invoices",
    "finance_invoice_lines",
    "finance_invoice_payments",
    "finance_accounting_exports",
  ]) {
    assert.match(allSql, new RegExp(`create table if not exists public\\.${table}\\b`, "i"), table);
  }
  assert.match(allSql, /alter table public\.%I enable row level security/i);
  assert.match(allSql, /alter table public\.external_organizations enable row level security/i);
  assert.match(allSql, /alter table public\.resource_access_grants enable row level security/i);
});

test("les bridges sont additifs et préservent les objets legacy", () => {
  assert.match(allSql, /add column if not exists canonical_project_id/i);
  assert.match(allSql, /add column if not exists catalog_skill_id/i);
  assert.match(allSql, /add column if not exists canonical_project_id uuid/i);
  assert.match(allSql, /add column if not exists source_hr_time_entry_id/i);
  assert.doesNotMatch(allSql, /alter table public\.(projects|hr_skills|project_time_entries)\s+rename/i);
});

test("l'ACL générique porte les cinq permissions et donne priorité au deny", () => {
  for (const permission of ["READ", "WRITE", "VALIDATE", "APPROVE", "SHARE"]) {
    assert.match(allSql, new RegExp(`'${permission}'`));
  }
  assert.match(allSql, /if matching_deny then return false/i);
  assert.match(allSql, /return matching_allow/i);
});

test("les tables Commerce historiquement sans RLS reçoivent un forward-fix", () => {
  for (const table of [
    "prospects",
    "fournisseurs",
    "offres",
    "offres_fiche_technique",
    "offres_gonogo",
    "commandes",
    "commande_lignes",
    "commande_revues",
  ]) {
    assert.match(allSql, new RegExp(`\\b${table}\\b`, "i"), table);
  }
  assert.match(allSql, /foreach target_table in array array\['prospects', 'fournisseurs', 'offres', 'commandes'\]/i);
  assert.match(allSql, /alter table public\.offres_fiche_technique enable row level security/i);
});

test("aucune table Academy ou LMS n'est créée", () => {
  assert.doesNotMatch(allSql, /create\s+table[^;]*(academy|lms|course|quiz|certification)/i);
});
