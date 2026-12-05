import test from "node:test";
import assert from "node:assert/strict";
import {FinancePeriodCommandError, throwFinancePeriodConflict} from "../../src/lib/finance/periodCommandServer.ts";
import {importClosureJournal, readClosureJournalSnapshot} from "../../src/lib/finance/closureReconciliation.ts";

const scope = {organizationId: "tenant-1", month: "2026-12-01"};
const original = {
  id: "original", organizationId: scope.organizationId, journalId: scope.organizationId, postedOn: "2026-12-31",
  kind: "FAE", currency: "EUR", signedMinorUnits: 12500, reconciliationKey: "ORDER-1/LINE-1",
  status: "posted", reversesEntryId: null,
};
const reversal = {
  ...original, id: "reversal", postedOn: "2027-01-01", signedMinorUnits: -12500, reversesEntryId: "original",
};
const snapshot = {
  ...scope, journalId: scope.organizationId, locked: true, revision: 3, limitExceeded: false,
  completeCoverage: {from: "2026-12-01", through: "2027-01-31"}, entries: [original, reversal],
};

test("the authorised snapshot reconciles across calendar years and retains its lock", () => {
  const result = readClosureJournalSnapshot(snapshot, scope);
  assert.equal(result.coverageComplete, true);
  assert.equal(result.locked, true);
  assert.equal(result.revision, 3);
  assert.deepEqual(result.rows, [{entryId: "original", status: "matched", reversalIds: ["reversal"],
    postedAfterOpening: false, kind: "FAE", currency: "EUR"}]);
});

test("wrong snapshots and any cross-tenant entry fail closed", () => {
  assert.throws(() => readClosureJournalSnapshot({...snapshot, month: "2026-11-01"}, scope), /month/);
  assert.throws(() => readClosureJournalSnapshot({...snapshot, organizationId: "tenant-2"}, scope), /organizationId/);
  assert.throws(() => readClosureJournalSnapshot({...snapshot, entries: [original, {...reversal, organizationId: "tenant-2"}]}, scope), /entries.2/);
  assert.throws(() => readClosureJournalSnapshot({...snapshot, completeCoverage: null}, scope), /coverage/);
  assert.throws(() => readClosureJournalSnapshot({...snapshot, entries: [{...original, status: "draft"}]}, scope), /entries.1/);
});

test("a server size limit is explicit and unavailable for reconciliation", () => {
  const limited = readClosureJournalSnapshot({...snapshot, limitExceeded: true, completeCoverage: null, entries: []}, scope);
  assert.equal(limited.limitExceeded, true);
  assert.equal(limited.coverageComplete, false);
  assert.deepEqual(limited.rows, []);
  assert.throws(() => readClosureJournalSnapshot({...snapshot, limitExceeded: true}, scope), /journal/);
});

test("the imported extract retains its provenance and insists on declared coverage", () => {
  const entries = [{
    id: original.id, postedOn: original.postedOn, kind: original.kind, currency: original.currency,
    signedMinorUnits: original.signedMinorUnits, reconciliationKey: original.reconciliationKey,
    status: original.status, reversesEntryId: original.reversesEntryId,
  }];
  const imported = importClosureJournal(JSON.stringify({
    ...scope, version: 1, journalId: "external-register", sourceDocument: "local extract", coverage: null, entries,
  }), scope);
  assert.equal(imported.sourceDocument, "local extract");
  assert.equal(imported.journalId, "external-register");
  assert.equal(imported.coverageComplete, false);
  assert.equal(imported.rows[0].status, "pending");
});

test("locked accounting periods keep a distinct HTTP conflict from stale revisions", () => {
  assert.throws(() => throwFinancePeriodConflict({code: "PT409", message: "FINANCE_PERIOD_CLOSURE_LOCKED"}),
    (error: unknown) => error instanceof FinancePeriodCommandError &&
      error.code === "FINANCE_PERIOD_CLOSURE_LOCKED" && error.status === 409);
  for (const code of ["PT409", "40001"]) {
    assert.throws(() => throwFinancePeriodConflict({code, message: "stale"}),
      (error: unknown) => error instanceof FinancePeriodCommandError &&
        error.code === "FINANCE_PERIOD_CONFLICT" && error.status === 409);
  }
  assert.doesNotThrow(() => throwFinancePeriodConflict({code: "42501", message: "denied"}));
});
