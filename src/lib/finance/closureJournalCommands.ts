import {dateDay} from "../business/calendar.ts";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const monthPattern = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])-01$/u;
export const closureJournalActions = ["post", "lock", "reopen", "reverse"] as const;
export type ClosureJournalAction = (typeof closureJournalActions)[number];
export type JournalScope = {organizationId: string; month: string};
export type PurchaseCutoffKind = "FNP" | "CCA";
export type JournalSourceSelection = JournalScope & {reference: string; lineNumber: number; kind?: PurchaseCutoffKind | "PCA"};
export type VerifiedClosureSource = JournalSourceSelection & {
  acceptedOn?: string;
  issuedOn?: string;
  ageDays?: number;
  daysUntilService?: number;
  periodStart?: string;
  periodEnd?: string;
  currency: string;
  maximumMinorUnits: number;
  evidenceVersionId: string;
};
type JournalWrite = {
  scope: JournalScope; commandId: string; revision: number;
} & (
  | {action: "lock"}
  | {action: "reopen"; reason: string}
  | {action: "reverse"; entryId: string}
  | {action: "post"; source: VerifiedClosureSource; amount: number; justification: string}
);
type JournalCommandReceipt = {month: string; locked: boolean; revision: number; entryId: string | null; auditId: string};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("FINANCE_CLOSURE_INVALID_RESPONSE");
  return value as Record<string, unknown>;
}

function validScope(scope: JournalScope) {
  return uuid.test(scope.organizationId) && monthPattern.test(scope.month) && scope.month < "2199-12-01";
}

export function closureSourceArgs(selection: JournalSourceSelection) {
  if (!validScope(selection) || !selection.reference || selection.reference.trim() !== selection.reference ||
      selection.reference.length > 145 || /[\u0000-\u001f]/u.test(selection.reference) ||
      !Number.isInteger(selection.lineNumber) || selection.lineNumber < 1 || selection.lineNumber > 200) {
    throw new Error("FINANCE_CLOSURE_JOURNAL_INPUT");
  }
  return {p_tenant: selection.organizationId, p_month: selection.month, p_action: "source",
    p_source_key: selection.reference, p_source_line_number: selection.lineNumber,
    ...(selection.kind ? {p_kind: selection.kind} : {})};
}

export function readVerifiedClosureSource(value: unknown, selection: JournalSourceSelection): VerifiedClosureSource {
  const item = record(value);
  let acceptedInMonth = false;
  try {
    acceptedInMonth = typeof item.acceptedOn === "string" && item.acceptedOn.startsWith(selection.month.slice(0, 7) + "-") &&
      Number.isFinite(dateDay(item.acceptedOn));
  } catch {
    acceptedInMonth = false;
  }
  let validPeriod = false;
  try {
    if (selection.kind && item.kind === selection.kind && typeof item.periodStart === "string" && typeof item.periodEnd === "string") {
      const start = dateDay(item.periodStart), end = dateDay(item.periodEnd), close = dateDay(selection.month);
      const [year, month] = selection.month.split("-").map(Number);
      const next = Date.UTC(year, month, 1) / 86_400_000;
      validPeriod = start <= end && (selection.kind === "FNP" ? end >= close && end < next : start >= next);
    }
  } catch {
    validPeriod = false;
  }
  let pcaTiming: Pick<VerifiedClosureSource,"issuedOn"|"ageDays"|"daysUntilService"> = {};
  if (selection.kind === "PCA") {
    if (typeof item.issuedOn !== "string" || typeof item.periodStart !== "string" ||
        typeof item.ageDays !== "number" || typeof item.daysUntilService !== "number" ||
        !Number.isSafeInteger(item.ageDays) || item.ageDays < 0 ||
        !Number.isSafeInteger(item.daysUntilService) || item.daysUntilService < 1) {
      throw new Error("FINANCE_CLOSURE_INVALID_RESPONSE");
    }
    const [year, month] = selection.month.split("-").map(Number);
    const close = Date.UTC(year, month, 1) / 86_400_000 - 1;
    const issued = dateDay(item.issuedOn);
    if (issued < dateDay(selection.month) || issued > close || close - issued !== item.ageDays ||
        dateDay(item.periodStart) - close !== item.daysUntilService) {
      throw new Error("FINANCE_CLOSURE_INVALID_RESPONSE");
    }
    pcaTiming = {issuedOn:item.issuedOn,ageDays:item.ageDays,daysUntilService:item.daysUntilService};
  }
  if (item.organizationId !== selection.organizationId || item.month !== selection.month ||
      item.reference !== selection.reference || item.lineNumber !== selection.lineNumber ||
      (selection.kind ? !validPeriod : !acceptedInMonth || typeof item.acceptedOn !== "string") ||
      typeof item.currency !== "string" || !/^[A-Z]{3}$/u.test(item.currency) ||
      typeof item.maximumMinorUnits !== "number" || !Number.isSafeInteger(item.maximumMinorUnits) ||
      item.maximumMinorUnits <= 0 || typeof item.evidenceVersionId !== "string" || !uuid.test(item.evidenceVersionId)) {
    throw new Error("FINANCE_CLOSURE_INVALID_RESPONSE");
  }
  const sourcePeriod = selection.kind ? {periodStart: item.periodStart as string, periodEnd: item.periodEnd as string}
    : {acceptedOn: item.acceptedOn as string};
  return {...selection, ...sourcePeriod, ...pcaTiming, currency: item.currency, maximumMinorUnits: item.maximumMinorUnits,
    evidenceVersionId: item.evidenceVersionId};
}

/** The issued BL stores amounts in cents. Parse without binary rounding. */
export function closureAmountMinorUnits(value: string) {
  const match = /^(\d{1,14})(?:[,.](\d{1,2}))?$/u.exec(value.trim());
  if (!match) return null;
  const amount = BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? "").padEnd(2, "0"));
  return amount > BigInt(0) && amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
}

export function closureJournalWriteArgs(command: JournalWrite) {
  const {scope, commandId, revision, action} = command;
  if (!validScope(scope) || !uuid.test(commandId) || !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error("FINANCE_CLOSURE_JOURNAL_INPUT");
  }
  const base = {p_tenant: scope.organizationId, p_month: scope.month, p_action: action,
    p_command_id: commandId, p_expected_revision: revision};
  if (action === "lock") return base;
  if (action === "reopen" && command.reason.trim() && command.reason.trim().length <= 500) {
    return {...base, p_reopen_reason: command.reason.trim()};
  }
  if (action === "reverse" && uuid.test(command.entryId)) return {...base, p_original_entry_id: command.entryId};
  if (action === "post" && command.source.organizationId === scope.organizationId && command.source.month === scope.month &&
      Number.isSafeInteger(command.amount) && command.amount > 0 &&
      (command.source.kind ? command.amount === command.source.maximumMinorUnits : command.amount <= command.source.maximumMinorUnits) &&
      command.justification.trim() && command.justification.trim().length <= 1000 &&
      uuid.test(command.source.evidenceVersionId) && /^[A-Z]{3}$/u.test(command.source.currency)) {
    const source = closureSourceArgs(command.source);
    return {...base, p_kind: command.source.kind ?? "FAE", p_currency: command.source.currency,
      p_signed_minor_units: (command.source.kind === "CCA" || command.source.kind === "PCA") ? -command.amount : command.amount,
      p_source_key: source.p_source_key, p_source_line_number: source.p_source_line_number,
      p_evidence_version_id: command.source.evidenceVersionId, p_justification: command.justification.trim()};
  }
  throw new Error("FINANCE_CLOSURE_JOURNAL_INPUT");
}

export function confirmClosureJournalWrite(value: unknown, command: JournalWrite): JournalCommandReceipt {
  const item = record(value);
  const requiresEntry = command.action === "post" || command.action === "reverse";
  if (item.month !== command.scope.month || item.revision !== command.revision + 1 ||
      typeof item.auditId !== "string" || !/^[1-9]\d{0,19}$/u.test(item.auditId) ||
      item.locked !== (command.action === "lock" || command.action === "reverse") ||
      (requiresEntry ? typeof item.entryId !== "string" || !uuid.test(item.entryId) : item.entryId !== null)) {
    throw new Error("FINANCE_CLOSURE_INVALID_RESPONSE");
  }
  return item as JournalCommandReceipt;
}

export type {JournalWrite};
