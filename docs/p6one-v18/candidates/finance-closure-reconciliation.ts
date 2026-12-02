import {dateDay} from "../../../src/lib/business/calendar.ts";
import {financeCollectionCurrencyCode} from "../../../src/lib/finance/collectionCurrencyCoverage.ts";

type CutOffKind = "PCA" | "FAE" | "FNP" | "CCA";

type JournalEntry = Readonly<{
  id: string;
  organizationId: string;
  journalId: string;
  postedOn: string;
  kind: CutOffKind;
  currency: string;
  signedMinorUnits: number;
  reconciliationKey: string;
  status: "draft" | "approved" | "posted";
  reversesEntryId: string | null;
}>;

type JournalSnapshot = Readonly<{
  organizationId: string;
  journalId: string;
  month: string;
  // Set only by a source that can attest complete coverage of the scoped journal.
  completeCoverage: {from: string; through: string} | null;
  entries: readonly JournalEntry[];
}>;

type ReconciliationStatus = "matched" | "pending" | "missing" | "incomplete" | "duplicate" | "mismatch";

function postedDay(value: string) {
  try {
    return dateDay(value);
  } catch {
    return null;
  }
}

function inside(day: number | null, start: number, end: number) {
  return day !== null && day >= start && day < end;
}

function monetaryEntry(entry: JournalEntry) {
  return entry.reconciliationKey.trim() !== "" && financeCollectionCurrencyCode(entry.currency) !== null &&
    Number.isSafeInteger(entry.signedMinorUnits) && entry.signedMinorUnits !== 0;
}

/** Reconcile existing posted journal facts within an already authorized tenant
 * and journal. Callers must enforce access on the source read. No output of the
 * operational closure review or calculated cut-off estimate is a journal fact. */
export function reconcileClosureReversals(snapshot: JournalSnapshot) {
  const closeStart = dateDay(snapshot.month);
  if (!snapshot.month.endsWith("-01")) throw new TypeError("FINANCE_CLOSURE_MONTH_REQUIRED");
  const [year, month] = snapshot.month.split("-").map(Number);
  if (year < 1900 || year > 2199) throw new RangeError("FINANCE_CLOSURE_MONTH_OUT_OF_RANGE");
  const reverseStart = Date.UTC(year, month, 1) / 86_400_000;
  const reverseEnd = Date.UTC(year, month + 1, 1) / 86_400_000;
  const from = snapshot.completeCoverage && postedDay(snapshot.completeCoverage.from);
  const through = snapshot.completeCoverage && postedDay(snapshot.completeCoverage.through);
  const complete = from !== null && through !== null && from <= closeStart && through >= reverseEnd - 1;

  const posted = snapshot.entries.filter(entry => entry.organizationId === snapshot.organizationId &&
    entry.journalId === snapshot.journalId && entry.status === "posted");
  const idCounts = new Map<string, number>();
  const reversalByOriginal = new Map<string, JournalEntry[]>();
  let undatedCount = 0;
  for (const entry of posted) {
    idCounts.set(entry.id, (idCounts.get(entry.id) ?? 0) + 1);
    if (postedDay(entry.postedOn) === null) undatedCount++;
    if (entry.reversesEntryId !== null) {
      const existing = reversalByOriginal.get(entry.reversesEntryId) ?? [];
      existing.push(entry);
      reversalByOriginal.set(entry.reversesEntryId, existing);
    }
  }

  const originals = posted.filter(entry => entry.reversesEntryId === null &&
    inside(postedDay(entry.postedOn), closeStart, reverseStart));
  const rows = originals.map(original => {
    const reversals = reversalByOriginal.get(original.id) ?? [];
    const reversal = reversals.length === 1 ? reversals[0] : null;
    let status: ReconciliationStatus;
    if ((idCounts.get(original.id) ?? 0) > 1 || reversals.length > 1 ||
        (reversal && (idCounts.get(reversal.id) ?? 0) > 1)) {
      status = "duplicate";
    } else if (!original.id.trim() || !monetaryEntry(original) || (reversal && !monetaryEntry(reversal))) {
      status = "mismatch";
    } else if (reversal && (
      !inside(postedDay(reversal.postedOn), reverseStart, reverseEnd) ||
      reversal.kind !== original.kind || reversal.reconciliationKey !== original.reconciliationKey ||
      financeCollectionCurrencyCode(reversal.currency) !== financeCollectionCurrencyCode(original.currency) ||
      reversal.signedMinorUnits !== -original.signedMinorUnits
    )) {
      status = "mismatch";
    } else if (!complete || undatedCount > 0) {
      status = reversal ? "incomplete" : "pending";
    } else {
      status = reversal ? "matched" : "missing";
    }
    const reversalDay = reversal && postedDay(reversal.postedOn);
    return {
      entryId: original.id,
      status,
      reversalIds: reversals.map(entry => entry.id),
      postedAfterOpening: inside(reversalDay, reverseStart + 1, reverseEnd),
    };
  });
  return {coverageComplete: complete && undatedCount === 0, undatedCount, rows};
}
