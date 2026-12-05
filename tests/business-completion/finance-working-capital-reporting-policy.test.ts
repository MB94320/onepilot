import assert from "node:assert/strict";
import test from "node:test";
import {
  canApproveWorkingCapitalPolicy,
  confirmedWorkingCapitalPolicy,
  readWorkingCapitalReportingPolicy,
  workingCapitalPolicyDocument,
} from "../../src/lib/finance/workingCapitalReportingPolicy.ts";

const tenant = "00000000-0000-0000-0000-000000000001";
const record = "00000000-0000-0000-0000-000000000041";
const author = "00000000-0000-0000-0000-000000000011";
const reviewer = "00000000-0000-0000-0000-000000000012";
const document = {
  reporting_currency: "EUR", effective_from: "2026-03-01", effective_to: "2026-03-31",
  decimal_places: 2, rounding: "HALF_EVEN", allow_negative: false,
  rate_type_by_nature: {payment: "payment-spot"}, max_rate_age_days: 5,
};
const row = {organization_id: tenant, kind: "POLICY", record_id: record, proposed_by: author,
  state: "DRAFT", revision: 1, document};

test("the pending panel binds the policy to the tenant and a distinct authorised reviewer", () => {
  const pending = readWorkingCapitalReportingPolicy(row, tenant);
  assert.throws(() => readWorkingCapitalReportingPolicy({...row, organization_id: reviewer}, tenant));
  assert.throws(() => readWorkingCapitalReportingPolicy({...row, document: null}, tenant));
  assert.equal(canApproveWorkingCapitalPolicy(pending, author, true), false);
  assert.equal(canApproveWorkingCapitalPolicy(pending, reviewer, false), false);
  assert.equal(canApproveWorkingCapitalPolicy(pending, reviewer, true), true);
});

test("the currency proposal enforces a valid dated policy and preserves approved rate conventions", () => {
  const current = readWorkingCapitalReportingPolicy({...row, state: "APPROVED"}, tenant);
  const form = {from: "2026-04-01", to: "2026-04-30", decimalPlaces: "2", rounding: "HALF_EVEN", allowNegative: false};
  assert.equal(workingCapitalPolicyDocument("", form, current), null);
  assert.equal(workingCapitalPolicyDocument("ZZZ", form, current), null);
  assert.equal(workingCapitalPolicyDocument("EUR", {...form, to: "2026-04-31"}, current), null);
  assert.equal(workingCapitalPolicyDocument("EUR", {...form, decimalPlaces: "7"}, current), null);
  assert.deepEqual(workingCapitalPolicyDocument("EUR", form, current),
    {...document, effective_from: "2026-04-01", effective_to: "2026-04-30"});
  assert.equal(workingCapitalPolicyDocument("EUR", {...form, to: form.from}, current)?.effective_to, form.from);
});

test("the panel refreshes only on a matching persisted revision receipt", () => {
  const receipt = {record_id: record, revision: 2, state: "APPROVED", replayed: false};
  assert.equal(confirmedWorkingCapitalPolicy(receipt, record, 1, "APPROVE"), true);
  assert.equal(confirmedWorkingCapitalPolicy({...receipt, revision: 1}, record, 1, "APPROVE"), false);
  assert.equal(confirmedWorkingCapitalPolicy({...receipt, record_id: author}, record, 1, "APPROVE"), false);
  assert.equal(confirmedWorkingCapitalPolicy({...receipt, state: "REJECTED"}, record, 1, "REJECT"), true);
});
