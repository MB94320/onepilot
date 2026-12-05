import { dateDay } from "../business/calendar.ts";
import { moneyCurrency, type ConversionPolicy } from "../business/money.ts";

type PolicyDocument = Omit<ConversionPolicy, "id" | "version" | "organization_id">;
type PolicyRevision = {
  recordId: string; revision: number; state: "DRAFT" | "APPROVED" | "REJECTED"; proposedBy: string;
  document: PolicyDocument;
};
type PolicyForm = {
  from: string; to: string; decimalPlaces: string; rounding: string; allowNegative: boolean;
};

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function validDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try { dateDay(value); return true; } catch { return false; }
}

export function readWorkingCapitalReportingPolicy(value: unknown, tenant: string): PolicyRevision | null {
  if (value === null) return null;
  const row = object(value);
  const document = object(row?.document);
  if (!row || !document || row.organization_id !== tenant || row.kind !== "POLICY"
    || typeof row.record_id !== "string" || !uuid.test(row.record_id)
    || typeof row.proposed_by !== "string" || !uuid.test(row.proposed_by)
    || typeof row.revision !== "number" || !Number.isSafeInteger(row.revision) || row.revision < 1
    || (row.state !== "DRAFT" && row.state !== "APPROVED" && row.state !== "REJECTED")
    || !moneyCurrency(document.reporting_currency) || !validDate(document.effective_from)
    || (document.effective_to != null && (!validDate(document.effective_to) || document.effective_to < document.effective_from))
    || typeof document.decimal_places !== "number" || !Number.isInteger(document.decimal_places) || document.decimal_places < 0 || document.decimal_places > 6
    || (document.rounding !== "HALF_UP" && document.rounding !== "HALF_EVEN")
    || typeof document.allow_negative !== "boolean" || !object(document.rate_type_by_nature)) {
    throw Error("FINANCE_REPORTING_POLICY_RESPONSE");
  }
  return {recordId: row.record_id, revision: row.revision, state: row.state, proposedBy: row.proposed_by,
    document: {...document, effective_to: document.effective_to ?? null, max_rate_age_days: document.max_rate_age_days ?? null} as PolicyDocument};
}

export function workingCapitalPolicyDocument(currency: string, form: PolicyForm, current: PolicyRevision | null): PolicyDocument | null {
  if (!moneyCurrency(currency) || !validDate(form.from) || (form.to && (!validDate(form.to) || form.to < form.from))
    || !/^[0-6]$/.test(form.decimalPlaces) || (form.rounding !== "HALF_UP" && form.rounding !== "HALF_EVEN")) return null;
  return {reporting_currency: currency, effective_from: form.from, effective_to: form.to || null,
    decimal_places: Number(form.decimalPlaces), rounding: form.rounding, allow_negative: form.allowNegative,
    rate_type_by_nature: current?.document.rate_type_by_nature ?? {},
    max_rate_age_days: current?.document.max_rate_age_days ?? null};
}

export function canApproveWorkingCapitalPolicy(policy: PolicyRevision | null, actor: string, allowed: boolean) {
  return !!policy && allowed && policy.state === "DRAFT" && policy.proposedBy !== actor;
}

export type WorkingCapitalPolicyOperation = "DRAFT" | "APPROVE" | "REJECT";

const expectedState = {DRAFT: "DRAFT", APPROVE: "APPROVED", REJECT: "REJECTED"} as const;

export function confirmedWorkingCapitalPolicy(value: unknown, record: string, earlierRevision: number, operation: WorkingCapitalPolicyOperation) {
  const receipt = object(value);
  return receipt?.record_id === record && receipt.revision === earlierRevision + 1
    && receipt.state === expectedState[operation] && typeof receipt.replayed === "boolean";
}
