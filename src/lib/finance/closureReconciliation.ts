import {dateDay} from "../business/calendar.ts";
import {closureJournalActions} from "./closureJournalCommands.ts";
import {financeCollectionCurrencyCode} from "./collectionCurrencyCoverage.ts";

type CutOffKind = "PCA" | "FAE" | "FNP" | "CCA";

type PcaTiming={issuedOn:string;serviceStart:string;ageDays:number;daysUntilService:number};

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
  pcaTiming?:PcaTiming;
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

export const CLOSURE_JOURNAL_IMPORT_LIMIT = 128 * 1024;
const IMPORT_LIMIT_ENTRIES = 500;
const kinds = ["PCA", "FAE", "FNP", "CCA"] as const;
const statuses = ["draft", "approved", "posted"] as const;

export class ClosureJournalImportError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(field);
    this.field = field;
  }
}

function importText(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > 150 || /[\u0000-\u001f]/u.test(value)) {
    throw new ClosureJournalImportError(path);
  }
  return value.trim();
}

function importObject(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) {
    throw new ClosureJournalImportError(path);
  }
  return value as Record<string, unknown>;
}

function importDate(value: unknown, path: string): string {
  const date = importText(value, path);
  if (!/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(date) || postedDay(date) === null) {
    throw new ClosureJournalImportError(path);
  }
  return date;
}

/** Validate an explicitly supplied document before local reconciliation.
 * Coverage describes the supplied export and has no system attestation. */
export function importClosureJournal(text: string, scope: {organizationId: string; month: string}) {
  if (text.length > CLOSURE_JOURNAL_IMPORT_LIMIT || new TextEncoder().encode(text).byteLength > CLOSURE_JOURNAL_IMPORT_LIMIT) {
    throw new ClosureJournalImportError("file.size");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ClosureJournalImportError("file.json");
  }
  const doc = importObject(raw, "document", ["version", "organizationId", "journalId", "sourceDocument", "month", "coverage", "entries"]);
  if (doc.version !== 1) throw new ClosureJournalImportError("version");
  if (doc.organizationId !== scope.organizationId) throw new ClosureJournalImportError("organizationId");
  const month = importDate(doc.month, "month");
  if (month !== scope.month || !month.endsWith("-01")) throw new ClosureJournalImportError("month");
  const journalId = importText(doc.journalId, "journalId");
  const sourceDocument = importText(doc.sourceDocument, "sourceDocument");
  return reconcileJournalDocument(doc.entries, doc.coverage, {organizationId: scope.organizationId, journalId, month, sourceDocument});
}

export function readClosureJournalSnapshot(value: unknown, scope: {organizationId: string; month: string}) {
  const doc = importObject(value, "journal", ["organizationId", "journalId", "month", "locked", "revision",
    "completeCoverage", "entries", "limitExceeded", "canValidate", "canApprove", "reversibleEntryIds", "history", "pcaAvailable"]);
  if (doc.organizationId !== scope.organizationId || doc.journalId !== scope.organizationId) {
    throw new ClosureJournalImportError("organizationId");
  }
  const month = importDate(doc.month, "month");
  if (month !== scope.month || !month.endsWith("-01")) throw new ClosureJournalImportError("month");
  if (typeof doc.locked !== "boolean" || typeof doc.limitExceeded !== "boolean" ||
      typeof doc.revision !== "number" || !Number.isSafeInteger(doc.revision) || doc.revision < 0 ||
      (doc.locked && doc.revision === 0)) throw new ClosureJournalImportError("journal");
  if (doc.limitExceeded && (doc.completeCoverage !== null || !Array.isArray(doc.entries) || doc.entries.length > 0)) {
    throw new ClosureJournalImportError("journal");
  }
  const reconciled = reconcileJournalDocument(doc.entries, doc.completeCoverage, {
    organizationId: scope.organizationId, journalId: scope.organizationId, month, sourceDocument: "",
  }, true);
  if (!doc.limitExceeded && !reconciled.coverageComplete) throw new ClosureJournalImportError("coverage");
  const canValidate = doc.canValidate ?? false;
  const canApprove = doc.canApprove ?? false;
  const pcaAvailable = doc.pcaAvailable ?? false;
  const reversibleEntryIds = doc.reversibleEntryIds ?? [];
  const rawHistory = doc.history ?? [];
  if (typeof canValidate !== "boolean" || typeof canApprove !== "boolean" || typeof pcaAvailable !== "boolean" || !Array.isArray(reversibleEntryIds) ||
      reversibleEntryIds.length > IMPORT_LIMIT_ENTRIES || !Array.isArray(rawHistory) || rawHistory.length > 20 ||
      ((!doc.locked || doc.limitExceeded || !canValidate) && reversibleEntryIds.length > 0)) {
    throw new ClosureJournalImportError("journal");
  }
  const unreversed = new Set(reconciled.rows.filter(row => row.status === "missing").map(row => row.entryId));
  const eligible = reversibleEntryIds.map(id => {
    if (typeof id !== "string" || !unreversed.delete(id)) throw new ClosureJournalImportError("reversibleEntryIds");
    return id;
  });
  const history = rawHistory.map(item => {
    const event = importObject(item, "history", ["id", "at", "bySelf", "action", "entryId", "reason"]);
    const action = closureJournalActions.find(action => action === event.action);
    if (!action || typeof event.id !== "string" || !/^\d{1,20}$/u.test(event.id) ||
        typeof event.at !== "string" || !Number.isFinite(Date.parse(event.at)) ||
        typeof event.bySelf !== "boolean" || (event.entryId !== null && typeof event.entryId !== "string") ||
        (event.reason !== null && (typeof event.reason !== "string" || event.reason.length > 500))) {
      throw new ClosureJournalImportError("history");
    }
    return {id: event.id, at: event.at, bySelf: event.bySelf, action, entryId: event.entryId, reason: event.reason};
  });
  return {...reconciled, locked: doc.locked, revision: doc.revision, limitExceeded: doc.limitExceeded,
    canValidate, canApprove, pcaAvailable, reversibleEntryIds: eligible, history};
}

function reconcileJournalDocument(rawEntries: unknown, rawCoverage: unknown,
  {organizationId, journalId, month, sourceDocument}: {
    organizationId: string; journalId: string; month: string; sourceDocument: string;
  }, internal = false,
) {
  let completeCoverage: JournalSnapshot["completeCoverage"] = null;
  if (rawCoverage !== null) {
    const coverage = importObject(rawCoverage, "coverage", ["from", "through"]);
    const from = importDate(coverage.from, "coverage.from");
    const through = importDate(coverage.through, "coverage.through");
    if (from > through) throw new ClosureJournalImportError("coverage.through");
    completeCoverage = {from, through};
  }
  if (!Array.isArray(rawEntries) || rawEntries.length > IMPORT_LIMIT_ENTRIES) {
    throw new ClosureJournalImportError("entries");
  }
  const entries = rawEntries.map((value, index): JournalEntry => {
    const path = "entries." + (index + 1);
    const fields = ["id", "postedOn", "kind", "currency", "signedMinorUnits", "reconciliationKey", "status", "reversesEntryId"];
    const entry = importObject(value, path, internal ? [...fields, "organizationId", "journalId", "pcaTiming"] : fields);
    if (internal && (entry.organizationId !== organizationId || entry.journalId !== journalId || entry.status !== "posted")) {
      throw new ClosureJournalImportError(path);
    }
    const kind = kinds.find(value => value === entry.kind);
    const status = statuses.find(value => value === entry.status);
    const currency = financeCollectionCurrencyCode(importText(entry.currency, path + ".currency"));
    if (!kind) throw new ClosureJournalImportError(path + ".kind");
    if (!status) throw new ClosureJournalImportError(path + ".status");
    if (!currency) throw new ClosureJournalImportError(path + ".currency");
    if (typeof entry.signedMinorUnits !== "number" || !Number.isSafeInteger(entry.signedMinorUnits)) {
      throw new ClosureJournalImportError(path + ".signedMinorUnits");
    }
    let pcaTiming:PcaTiming|undefined;
    if(entry.pcaTiming!==undefined){
      if(kind!=="PCA"||entry.reversesEntryId!==null)throw new ClosureJournalImportError(path + ".pcaTiming");
      const timing=importObject(entry.pcaTiming,path + ".pcaTiming",["issuedOn","serviceStart","ageDays","daysUntilService"]);
      const issuedOn=importDate(timing.issuedOn,path + ".pcaTiming.issuedOn");
      const serviceStart=importDate(timing.serviceStart,path + ".pcaTiming.serviceStart");
      const close=dateDay(importDate(entry.postedOn,path + ".postedOn"));
      if(typeof timing.ageDays!=="number"||typeof timing.daysUntilService!=="number"||
         !Number.isSafeInteger(timing.ageDays)||timing.ageDays<0||
         !Number.isSafeInteger(timing.daysUntilService)||timing.daysUntilService<1||
         close-dateDay(issuedOn)!==timing.ageDays||dateDay(serviceStart)-close!==timing.daysUntilService){
        throw new ClosureJournalImportError(path + ".pcaTiming");
      }
      pcaTiming={issuedOn,serviceStart,ageDays:timing.ageDays,daysUntilService:timing.daysUntilService};
    }
    return {
      id: importText(entry.id, path + ".id"),
      organizationId,
      journalId,
      postedOn: importDate(entry.postedOn, path + ".postedOn"),
      kind,
      currency,
      signedMinorUnits: entry.signedMinorUnits,
      reconciliationKey: importText(entry.reconciliationKey, path + ".reconciliationKey"),
      status,
      ...(pcaTiming?{pcaTiming}:{}),
      reversesEntryId: entry.reversesEntryId === null ? null : importText(entry.reversesEntryId, path + ".reversesEntryId"),
    };
  });
  const result = reconcileClosureReversals({organizationId, journalId, month, completeCoverage, entries});
  const entriesById = new Map(entries.filter(entry => entry.status === "posted").map(entry => [entry.id, entry]));
  return {journalId, sourceDocument, month, ...result,
    rows: result.rows.map(row => {
      const entry = row.status === "duplicate" ? undefined : entriesById.get(row.entryId);
      return {...row, kind: entry?.kind, currency: entry?.currency, ...(entry?.pcaTiming?{pcaTiming:entry.pcaTiming}:{})};
    })};
}
