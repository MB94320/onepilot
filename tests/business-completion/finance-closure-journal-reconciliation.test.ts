import test from "node:test";
import assert from "node:assert/strict";
import {closureAmountMinorUnits, closureJournalWriteArgs, closureSourceArgs, confirmClosureJournalWrite, readVerifiedClosureSource} from "../../src/lib/finance/closureJournalCommands.ts";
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

const canonicalScope = {organizationId: "00000000-0000-0000-0000-000000000001", month: "2026-12-01"};
const canonicalEvidence = "00000000-0000-0000-0000-000000000701";
const canonicalSelection = {...canonicalScope, reference: "BL-2026-001", lineNumber: 1};
const verifiedSource = {...canonicalSelection, acceptedOn: "2026-12-30", currency: "EUR", maximumMinorUnits: 15000,
  evidenceVersionId: canonicalEvidence};

test("the FAE source and the actual write use the same verified BL line and exact evidence version", () => {
  const request = closureSourceArgs(canonicalSelection);
  assert.deepEqual(request, {p_tenant: canonicalScope.organizationId, p_month: canonicalScope.month,
    p_action: "source", p_source_key: canonicalSelection.reference, p_source_line_number: 1});
  assert.deepEqual(readVerifiedClosureSource(verifiedSource, canonicalSelection), verifiedSource);
  assert.throws(() => readVerifiedClosureSource({...verifiedSource, lineNumber: 2}, canonicalSelection), /INVALID_RESPONSE/);
  assert.throws(() => readVerifiedClosureSource({...verifiedSource, acceptedOn: "2027-01-01"}, canonicalSelection), /INVALID_RESPONSE/);
  const post = {scope: canonicalScope, commandId: "00000000-0000-0000-0000-000000000801", revision: 1,
    action: "post" as const, source: verifiedSource, amount: 12505, justification: "Vérifié avec les justificatifs"};
  assert.deepEqual(closureJournalWriteArgs(post), {
    ...request, p_action: "post", p_command_id: post.commandId, p_expected_revision: 1,
    p_kind: "FAE", p_currency: "EUR", p_signed_minor_units: 12505, p_evidence_version_id: canonicalEvidence,
    p_justification: post.justification,
  });
  assert.throws(() => closureJournalWriteArgs({...post, amount: 15001}), /JOURNAL_INPUT/);
  assert.throws(() => closureJournalWriteArgs({...post, scope: {...canonicalScope, month: "2026-11-01"}}), /JOURNAL_INPUT/);
  assert.throws(() => closureJournalWriteArgs({...post, justification: " "}), /JOURNAL_INPUT/);
  assert.throws(() => confirmClosureJournalWrite({month: canonicalScope.month, locked: false, revision: 1, entryId: null}, post),
    /INVALID_RESPONSE/);
  assert.equal(confirmClosureJournalWrite({month: canonicalScope.month, locked: false,
    revision: 2, entryId: canonicalEvidence, auditId: "77"}, post).entryId, canonicalEvidence);
});

test("French and English amount input use exact cents and reject ambiguous amounts", () => {
  assert.equal(closureAmountMinorUnits("42,09"), 4209);
  assert.equal(closureAmountMinorUnits("42.09"), 4209);
  assert.equal(closureAmountMinorUnits("12"), 1200);
  assert.equal(closureAmountMinorUnits("1 000,00"), null);
  assert.equal(closureAmountMinorUnits("0"), null);
  assert.equal(closureAmountMinorUnits("12,095"), null);
  assert.equal(closureAmountMinorUnits("90071992547409.92"), null);
});

test("journal controls default closed and only expose extourne targets for unlocked N+1", () => {
  assert.equal(readClosureJournalSnapshot(snapshot, scope).canValidate, false);
  assert.equal(readClosureJournalSnapshot(snapshot, scope).canApprove, false);
  const audit = {id: "998", at: "2026-12-31T12:00:00Z", bySelf: true, action: "lock", entryId: null, reason: null};
  const openCandidate = {...snapshot, entries: [original], canValidate: true, canApprove: false,
    reversibleEntryIds: [original.id], history: [audit]};
  assert.deepEqual(readClosureJournalSnapshot(openCandidate, scope).reversibleEntryIds, [original.id]);
  assert.deepEqual(readClosureJournalSnapshot(openCandidate, scope).history, [audit]);
  assert.throws(() => readClosureJournalSnapshot({...openCandidate, locked: false}, scope), /journal/);
  assert.throws(() => readClosureJournalSnapshot({...openCandidate, entries: [original, reversal]}, scope), /reversibleEntryIds/);
  assert.throws(() => readClosureJournalSnapshot({...openCandidate, history: [{...audit, action: "other"}]}, scope), /history/);
});

test("supplier cut-off uses the exact attested amount, period and sign for the shared journal", () => {
  const cases = [
    {kind: "FNP", periodStart: "2026-12-01", periodEnd: "2026-12-20", minor: 7000},
    {kind: "CCA", periodStart: "2027-01-01", periodEnd: "2027-01-31", minor: -10000},
  ] as const;
  for (const {kind, periodStart, periodEnd, minor} of cases) {
    const selection = {...canonicalScope, kind, reference: "EXTRACT-1", lineNumber: 1};
    const source = {...selection, currency: "EUR", maximumMinorUnits: Math.abs(minor),
      evidenceVersionId: canonicalEvidence, periodStart, periodEnd};
    const attested = readVerifiedClosureSource(source, selection);
    const command = {scope: canonicalScope, commandId: "00000000-0000-0000-0000-000000000801", revision: 1,
      action: "post" as const, source: attested, amount: attested.maximumMinorUnits, justification: "Pièces achats vérifiées"};
    assert.equal(closureSourceArgs(selection).p_kind, kind);
    const args = closureJournalWriteArgs(command);
    assert.ok("p_signed_minor_units" in args);
    assert.equal(args.p_signed_minor_units, minor);
    assert.throws(() => closureJournalWriteArgs({...command, amount: Math.abs(minor)-1}), /JOURNAL_INPUT/);
    assert.throws(() => readVerifiedClosureSource({...source, periodStart: "2026-11-01", periodEnd: "2027-01-10"}, selection),
      /INVALID_RESPONSE/);
  }
});


test("PCA consumes exact deferred net cents and exposes source aging separately from legacy journal entries",()=>{
  const selected={organizationId:"20000000-0000-4000-8000-000000000001",month:"2026-12-01",
    reference:"FAC-2026-001",lineNumber:1,kind:"PCA" as const};
  const source=readVerifiedClosureSource({...selected,issuedOn:"2026-12-20",periodStart:"2027-01-15",periodEnd:"2027-01-31",
    ageDays:11,daysUntilService:15,currency:"EUR",maximumMinorUnits:3000,evidenceVersionId:"30000000-0000-4000-8000-000000000001"},selected);
  const write={scope:selected,commandId:"30000000-0000-4000-8000-000000000002",revision:0,action:"post" as const,
    source,amount:3000,justification:"Facturation anticipée vérifiée"};
  const args=closureJournalWriteArgs(write);
  assert.ok("p_signed_minor_units" in args);
  assert.equal(args.p_signed_minor_units,-3000);
  assert.throws(()=>closureJournalWriteArgs({...write,amount:2999}),/INPUT/);
  const timing={issuedOn:"2026-12-20",serviceStart:"2027-01-15",ageDays:11,daysUntilService:15};
  const aging=readClosureJournalSnapshot({...snapshot,pcaAvailable:true,entries:[
    {...original,kind:"PCA",signedMinorUnits:-3000,pcaTiming:timing},{...reversal,kind:"PCA",signedMinorUnits:3000},
  ]},scope);
  assert.equal(aging.pcaAvailable,true);
  assert.deepEqual(aging.rows[0].pcaTiming,timing);
  assert.throws(()=>readClosureJournalSnapshot({...snapshot,entries:[{...original,kind:"PCA",
    pcaTiming:{...timing,ageDays:12}}]},scope),/pcaTiming/);
});
