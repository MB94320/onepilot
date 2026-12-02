import assert from "node:assert/strict";
import {test} from "node:test";
import {
  closureReviewProjects, closureReviewRequest, parseClosureReviewState,
} from "../../src/lib/finance/closureReviewWorkflow.ts";

const organizationId = "11111111-1111-4111-8111-111111111111";
const projectId = "22222222-2222-4222-8222-222222222222";

test("project and organisation forms use distinct RPCs and exact scope arguments", () => {
  const write = {expectedRevision: 4, status: "reviewed" as const, assignment: "keep" as const,
    dueDate: "2026-03-03", memo: "Management controls reviewed"};
  assert.deepEqual(closureReviewRequest({scope: "project", organizationId, projectId, period: "2026-02-01"}, write), {
    name: "p6one_finance_project_review",
    args: {p_tenant: organizationId, p_project: projectId, p_period: "2026-02-01", p_action: "save",
      p_expected_revision: 4, p_status: "reviewed", p_assignment: "keep",
      p_due_date: "2026-03-03", p_memo: write.memo},
  });
  assert.deepEqual(closureReviewRequest({scope: "organization", organizationId, kind: "year", period: "2026-01-01"}), {
    name: "p6one_finance_closure_review",
    args: {p_tenant: organizationId, p_kind: "year", p_period: "2026-01-01", p_action: "get"},
  });
});

test("project picker lists distinct complete months from the selected rows", () => {
  const row = {projectId, projectCode: "PRJ-42", projectLabel: "Pilot project",
    period: {period_start: "2026-02-01", period_end: "2026-02-28"}};
  assert.deepEqual(closureReviewProjects([row, row,
    {...row, period: {period_start: "2026-01-01", period_end: "2026-01-31"}},
    {...row, period: {period_start: "2026-03-01", period_end: "2026-03-30"}},
    {...row, period: {period_start: "2026-04-02", period_end: "2026-04-30"}},
    {...row, projectId: "", period: {period_start: "2026-05-01", period_end: "2026-05-31"}},
  ]), [{id: projectId, label: "PRJ-42 · Pilot project", months: ["2026-02", "2026-01"]}]);
});

test("project state rejects the organisation response and refuses inconsistent source authority", () => {
  const empty = {canWrite: false, review: null, history: []};
  assert.deepEqual(parseClosureReviewState(empty), empty);
  assert.throws(() => parseClosureReviewState(empty, "project"));
  assert.deepEqual(parseClosureReviewState({...empty, sourceReady: false}, "project"),
    {...empty, sourceReady: false});
  assert.deepEqual(parseClosureReviewState({...empty, sourceReady: true, canWrite: true}, "project"),
    {...empty, sourceReady: true, canWrite: true});
  assert.throws(() => parseClosureReviewState({...empty, sourceReady: false, canWrite: true}, "project"));
});
