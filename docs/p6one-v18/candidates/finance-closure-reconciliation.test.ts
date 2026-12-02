import assert from "node:assert/strict";
import {test} from "node:test";
import {reconcileClosureReversals} from "./finance-closure-reconciliation.ts";

const original = {
  id: "ext-n-a", organizationId: "orion", journalId: "adjustments", postedOn: "2026-12-31",
  currency: "EUR", kind: "FAE", signedMinorUnits: 180_000, reconciliationKey: "ORDER-A:3",
  status: "posted", reversesEntryId: null,
} as const;
const reversal = {
  ...original, id: "ext-n1-a", postedOn: "2027-01-01", signedMinorUnits: -180_000,
  reversesEntryId: original.id,
} as const;
const snapshot = {
  organizationId: "orion", journalId: "adjustments", month: "2026-12-01",
  completeCoverage: {from: "2026-12-01", through: "2027-01-31"},
  entries: [original, reversal],
};

test("reconciles an explicit posted and exact opposite across December and January", () => {
  assert.deepEqual(reconcileClosureReversals(snapshot), {
    coverageComplete: true, undatedCount: 0,
    rows: [{entryId: original.id, status: "matched", reversalIds: [reversal.id], postedAfterOpening: false}],
  });
});

test("incomplete coverage cannot confirm a matching pair or a missing reversal", () => {
  const partial = {...snapshot, completeCoverage: {from: "2026-12-01", through: "2027-01-20"}};
  assert.equal(reconcileClosureReversals(partial).rows[0].status, "incomplete");
  assert.equal(reconcileClosureReversals({...partial, entries: [original]}).rows[0].status, "pending");
  assert.equal(reconcileClosureReversals({...snapshot, entries: [original]}).rows[0].status, "missing");
  assert.deepEqual(reconcileClosureReversals({...snapshot, completeCoverage: null, entries: []}), {
    coverageComplete: false, undatedCount: 0, rows: [],
  });
});

test("ignores entries from other tenants and journals and unposted approvals", () => {
  const result = reconcileClosureReversals({...snapshot, entries: [
    original,
    {...reversal, organizationId: "nexa"},
    {...reversal, journalId: "sales"},
    {...reversal, status: "approved"},
  ]});
  assert.deepEqual(result.rows, [{entryId: original.id, status: "missing", reversalIds: [], postedAfterOpening: false}]);
});

test("detects repeated reversals and duplicate identifiers instead of netting them", () => {
  const result = reconcileClosureReversals({...snapshot, entries: [original, reversal, {...reversal, id: "retry"}]});
  assert.equal(result.rows[0].status, "duplicate");
  const duplicatedId = {...snapshot, entries: [original, reversal, {...reversal, reversesEntryId: "other"}]};
  assert.equal(reconcileClosureReversals(duplicatedId).rows[0].status, "duplicate");
});

test("requires source link, currency, kind, exact opposite amount and the following month", () => {
  for (const invalid of [
    {...reversal, postedOn: "2027-02-01"}, {...reversal, postedOn: "2026-12-31"},
    {...reversal, currency: "USD"}, {...reversal, kind: "CCA"} as const,
    {...reversal, signedMinorUnits: -179_999}, {...reversal, signedMinorUnits: 180_000},
    {...reversal, reconciliationKey: "ORDER-B:3"},
  ]) {
    assert.equal(reconcileClosureReversals({...snapshot, entries: [original, invalid]}).rows[0].status, "mismatch");
  }
  assert.equal(reconcileClosureReversals({...snapshot, entries: [original, {...reversal, reversesEntryId: "other"}]}).rows[0].status, "missing");
});

test("a malformed date prevents a complete journal result and a non-month selection is rejected", () => {
  const result = reconcileClosureReversals({...snapshot, entries: [original, reversal, {...original, id: "bad", postedOn: "2027-02-30"}]});
  assert.equal(result.coverageComplete, false);
  assert.equal(result.undatedCount, 1);
  assert.equal(result.rows[0].status, "incomplete");
  assert.throws(() => reconcileClosureReversals({...snapshot, month: "2026-12-02"}), /FINANCE_CLOSURE_MONTH_REQUIRED/);
});


test("reports a reversal posted later than opening within N+1", () => {
  const result = reconcileClosureReversals({...snapshot, entries: [original, {...reversal, postedOn: "2027-01-02"}]});
  assert.equal(result.rows[0].status, "matched");
  assert.equal(result.rows[0].postedAfterOpening, true);
});