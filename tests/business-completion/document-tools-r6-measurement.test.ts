import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("GED/Pulse table, export and drawer share the governed measured-rate contract", () => {
  const page = readFileSync("src/components/platform/DocumentToolsPage.tsx", "utf8");
  assert.match(page, /formatAssistantMeasuredSuccessRate\(row\.success_rate_percent,row\.last_run_at,language\)/);
  assert.match(page, /formatAssistantMeasuredSuccessRate\(selected\.success_rate_percent,selected\.last_run_at,language\)/);
  assert.match(page, /label:copy\.columns\.assistants\.owner/);
  assert.match(page, /label:copy\.columns\.assistants\.successRate/);
  assert.match(page, /measuredAssistantSuccessRate\(row\.success_rate_percent,row\.last_run_at\)!==null/);
  assert.match(page, /label=\{copy\.kpis\.assistants\.measured\} value=\{formatCount\(measuredAssistants\)\}/);
});

test("the local schema contract explains why an unexecuted assistant zero is not a KPI", () => {
  const migration = readFileSync("supabase/migrations/202607060033_onepilot_v13_business_consolidation.sql", "utf8");
  assert.match(migration, /last_run_at timestamptz/);
  assert.match(migration, /success_rate_percent numeric\(7,2\) not null default 0/);
});
