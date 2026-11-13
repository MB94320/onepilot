import assert from "node:assert/strict";
import test from "node:test";
import { buildGoldenAlerts, emptyProjectFilters, filterGoldenProjects, sortGoldenRows, type GoldenAction, type GoldenDeliverable, type GoldenProject, type GoldenRisk } from "../../src/lib/projects/goldenModel.ts";

// Synthetic fixtures are confined to tests, never bundled as frontend business truth.
const project = (overrides: Partial<GoldenProject> = {}) => ({ id: "p-a", code: "P-A", name: "Projet A", status: "active", manager_name: "Manager A", client_label: "Client A", currency: "EUR", health_status: "green", archived_at: null, start_date: "2026-01-01", end_date: "2026-12-31", ...overrides }) as GoldenProject;
test("default filters preserve real unarchived population", () => assert.equal(filterGoldenProjects([project(), project({ id: "archived", archived_at: "2026-01-01" })], emptyProjectFilters).length, 1));
test("search matches client and manager case-insensitively", () => assert.equal(filterGoldenProjects([project()], { ...emptyProjectFilters, search: "MANAGER a" }).length, 1));
for (const key of ["status", "manager", "client", "health", "currency"] as const) test(`filter ${key} excludes nonmatching rows`, () => assert.equal(filterGoldenProjects([project()], { ...emptyProjectFilters, [key]: "unmatched" }).length, 0));
test("date bounds do not include unknown dates", () => assert.equal(filterGoldenProjects([project({ archived_at: null, start_date: null })], { ...emptyProjectFilters, start: "2026-01-01" }).length, 0));
test("filters combine as intersection", () => assert.equal(filterGoldenProjects([project()], { ...emptyProjectFilters, manager: "Manager A", currency: "USD" }).length, 0));
test("numeric sort ascending, descending, null last and no mutation", () => {
  const rows = [{ value: 10 }, { value: null }, { value: 2 }];
  assert.deepEqual(sortGoldenRows(rows, (row) => row.value, "asc").map((row) => row.value), [2, 10, null]);
  assert.deepEqual(sortGoldenRows(rows, (row) => row.value, "desc").map((row) => row.value), [10, 2, null]);
  assert.deepEqual(rows.map((row) => row.value), [10, null, 2]);
});
const risk = (overrides: Partial<GoldenRisk> = {}) => ({ id: "r-a", project_id: "p-a", probability: 4, impact: 4, inherent_score: null, status: "open", archived_at: null, closed_at: null, title: "Risque A", ...overrides }) as GoldenRisk;
const action = (overrides: Partial<GoldenAction> = {}) => ({ id: "a-a", project_id: "p-a", status: "open", due_date: "2026-08-01", archived_at: null, closed_at: null, actual_completion_date: null, title: "Action A", ...overrides }) as GoldenAction;
const deliverable = (overrides: Partial<GoldenDeliverable> = {}) => ({ id: "d-a", project_id: "p-a", status: "planned", planned_date: "2026-08-01", archived_at: null, actual_delivery_date: null, accepted_date: null, name: "Livrable A", ...overrides }) as GoldenDeliverable;
const ids = new Set(["p-a"]);
test("alerts are scoped to filtered projects", () => assert.equal(buildGoldenAlerts(new Set(), [risk()], [action()], [deliverable()], "2026-08-31").length, 0));
test("no alerts invented without rows", () => assert.deepEqual(buildGoldenAlerts(ids, [], [], [], "2026-08-31"), []));
test("three real conditions trigger exactly three signals", () => assert.equal(buildGoldenAlerts(ids, [risk()], [action()], [deliverable()], "2026-08-31").length, 3));
test("closed risk, completed action and delivered object are excluded", () => assert.equal(buildGoldenAlerts(ids, [risk({ archived_at: null, closed_at: "2026-08-10" })], [action({ archived_at: null, actual_completion_date: "2026-08-10" })], [deliverable({ archived_at: null, status: "delivered" })], "2026-08-31").length, 0));
test("unknown due date is not overdue", () => assert.equal(buildGoldenAlerts(ids, [], [action({ archived_at: null, due_date: null })], [], "2026-08-31").length, 0));
test("replanned date supersedes initial date", () => assert.equal(buildGoldenAlerts(ids, [], [action({ archived_at: null, replanned_due_date: "2026-09-10" })], [deliverable({ archived_at: null, replanned_date: "2026-09-10" })], "2026-08-31").length, 0));
// P6ONE 4×4: the measured probability/impact pair is authoritative, not a
// contradictory historical stored score. A zero must not hide a critical risk.
test("canonical 4×4 evaluation is not hidden by a stale stored zero", () => assert.equal(buildGoldenAlerts(ids, [risk({ archived_at: null, inherent_score: 0 })], [], [], "2026-08-31").length, 1));
