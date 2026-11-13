import assert from "node:assert/strict";
import {test} from "node:test";
import {buildDemoRhAuditPackage} from "../../scripts/p6one-demo360-rh-audit-package.mjs";

test("le lot Temps Audit exige la cible vide et son autorité canonique avant le DDL", () => {
  const sql = buildDemoRhAuditPackage();
  const boundary = sql.indexOf("ADD COLUMN canonical_project_id");
  assert.ok(boundary > 0);
  assert.match(sql.slice(0, boundary), /current_database\(\) <> 'p6one_demo360_v25'/);
  assert.match(sql.slice(0, boundary), /DEMO_RH_AUDIT_AUTHORITY_REQUIRED/);
  assert.match(sql.slice(0, boundary), /EXISTS \(SELECT FROM auth\.users\)/);
  assert.doesNotMatch(sql, /^(BEGIN;|COMMIT;|ROLLBACK;|GRANT\b|NOTIFY\b)/m);
});

test("Temps conserve le RPC transactionnel, le journal, la clé canonique et la garde du plan", () => {
  const sql = buildDemoRhAuditPackage();
  assert.match(sql, /canonical_project_id uuid REFERENCES public\.project_projects\(id\)/);
  assert.match(sql, /CREATE FUNCTION public\.p6one_hr_save_time_entries\(p_organization_id uuid,p_entries jsonb\) RETURNS uuid\[\]/);
  assert.match(sql, /RH_TIME_CONCURRENT_UPDATE/);
  assert.match(sql, /RH_TIME_INDEPENDENT_VALIDATION_REQUIRED/);
  assert.match(sql, /hr_audit_logs_entity_type_check CHECK\(entity_type IN\('employee','contract','time_activity',/);
  assert.match(sql, /CREATE UNIQUE INDEX rh_time_canonical_project_day_unique/);
  assert.match(sql, /RH_TIME_UNPLANNED_REASON_REQUIRED/);
});

test("Audit reçoit uniquement les deux colonnes approuvées et les droits restent fermés", () => {
  const sql = buildDemoRhAuditPackage();
  assert.match(sql, /ALTER TABLE public\.project_audits\s+ADD COLUMN IF NOT EXISTS template_snapshot jsonb,\s+ADD COLUMN IF NOT EXISTS workflow_stage text NOT NULL DEFAULT 'planned';/);
  assert.doesNotMatch(sql, /CREATE.*p6one_delivery|ALTER TABLE public\.project_audit_responses/);
  assert.match(sql, /REVOKE ALL ON public\.hr_time_activity_entries, public\.hr_audit_logs, public\.project_audits\s+FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.p6one_hr_save_time_entries\(uuid,jsonb\)[^\n]*\s+FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(sql, /has_table_privilege[\s\S]*has_function_privilege[\s\S]*polpermissive[\s\S]*DEMO_RH_AUDIT_QUARANTINE_FAILED/);
});
