import test from "node:test";
import assert from "node:assert/strict";
import {
  expenseDraftAmountCents, expenseDraftContractUnavailable, expenseDraftReadArgs, expenseDraftReadbackConfirmed, expenseDraftSaveArgs, readExpenseDraftSnapshot,
} from "../../src/lib/finance/expenseDraftCommand.ts";

const scope = {organizationId: "00000000-0000-0000-0000-000000000001", month: "2026-01-01"};
const employeeId = "00000000-0000-0000-0000-000000000051";
const reportId = "00000000-0000-0000-0000-000000000061";
const lineId = "00000000-0000-0000-0000-000000000071";
const revision = "2026-01-05T10:00:00Z";
const row = {id: lineId, organization_id: scope.organizationId, report_id: reportId,
  expense_date: "2026-01-03", nature: "Rail", justification: null, supplier_name: null, project_id: null,
  client_name: null, billable_to_client: false, currency: "EUR", receipt_status: "missing",
  amount_excluding_tax: 10, vat_amount: 2, amount_including_tax: 12, amount_eur: 12, is_compliant: null,
  updated_at: revision, archived_at: null};
const persisted = {...scope, employeeId, employeeName: "Recette", state: "draft", canWrite: true, auditId: "25",
  report: {id: reportId, organization_id: scope.organizationId, employee_id: employeeId, employee_name: "Recette",
    employee_number: "QA-EXP-001", report_number: "NDF-2026-001", expense_month: scope.month,
    project_id: null, client_name: null, billable_to_client: false, status: "draft", total_amount: 12,
    reimbursable_amount: 12, updated_at: revision, archived_at: null},
  lines: [row]};

test("a draft read and save carry only the exact month, revision and canonical line input", () => {
  assert.deepEqual(expenseDraftReadArgs(scope), {p_tenant: scope.organizationId, p_month: scope.month, p_action: "get"});
  const items = [{id: lineId, expenseDate: row.expense_date, nature: "Rail", netCents: 1000, vatCents: 200}];
  const commandId = "00000000-0000-0000-0000-000000000081";
  assert.deepEqual(expenseDraftSaveArgs(scope, {commandId, expectedRevision: revision, projectId: null, billable: false, items}),
    {p_tenant: scope.organizationId, p_month: scope.month, p_action: "save", p_command_id: commandId,
      p_expected_revision: revision, p_project: null, p_billable: false, p_items: items});
  assert.throws(() => expenseDraftSaveArgs(scope, {commandId, expectedRevision: revision, projectId: null, billable: true, items}),
    /DRAFT_INPUT/);
});

test("expense amounts are converted to exact centimes in FR and EN", () => {
  assert.equal(expenseDraftAmountCents("1,04"), 104);
  assert.equal(expenseDraftAmountCents("10.99"), 1099);
  assert.equal(expenseDraftAmountCents("0"), 0);
  assert.equal(expenseDraftAmountCents("3.005"), null);
  assert.equal(expenseDraftAmountCents("-2.25"), null);
  assert.equal(expenseDraftAmountCents("90071992547409.92"), null);
});

test("F5 confirmation needs matching audit, employee, header and actual line values", () => {
  const snapshot = readExpenseDraftSnapshot(persisted, scope);
  assert.equal(expenseDraftReadbackConfirmed(snapshot, readExpenseDraftSnapshot(structuredClone(persisted), scope)), true);
  assert.equal(expenseDraftReadbackConfirmed(snapshot, readExpenseDraftSnapshot({...persisted, auditId: "26"}, scope)), false);
  assert.equal(expenseDraftReadbackConfirmed(snapshot, readExpenseDraftSnapshot({...persisted,
    lines: [{...row, amount_including_tax: 12.5}]}, scope)), false);
  assert.throws(() => readExpenseDraftSnapshot({...persisted, lines: [{...row, report_id: employeeId}]}, scope), /UNCONFIRMED/);
  assert.throws(() => readExpenseDraftSnapshot({...persisted, lines: [{...row, expense_date: "2026-01-99"}]}, scope), /UNCONFIRMED/);
  assert.throws(() => readExpenseDraftSnapshot({...persisted, lines: [row, row]}, scope), /UNCONFIRMED/);
  assert.throws(() => readExpenseDraftSnapshot({...persisted, month: "2026-02-01"}, scope), /UNCONFIRMED/);
});

test("only an absent expense RPC permits the historical editor, never a denial or missing dependency", () => {
  const absent="Could not find the function public.p6one_finance_expense_draft(p_action, p_month, p_tenant) in the schema cache";
  assert.equal(expenseDraftContractUnavailable({code:"PGRST202",message:absent}),true);
  assert.equal(expenseDraftContractUnavailable({code:"42883",message:"function public.p6one_finance_expense_draft(uuid, date, text) does not exist"}),true);
  for (const code of ["42501","PGRST301","PGRST203","PT409",""]) {
    assert.equal(expenseDraftContractUnavailable({code,message:absent}),false);
  }
  assert.equal(expenseDraftContractUnavailable({code:"42883",message:"function public.next_project_code(uuid, integer, text) does not exist"}),false);
  assert.equal(expenseDraftContractUnavailable(null),false);
});
