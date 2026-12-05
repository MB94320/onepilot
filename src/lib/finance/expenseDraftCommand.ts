import {dateDay} from "../business/calendar.ts";
import {readDecimal} from "../business/decimal.ts";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const monthDate = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])-01$/u;

export const expenseDraftRpcName = "p6one_finance_expense_draft";

export function expenseDraftContractUnavailable(error: {code: string; message: string} | null) {
  // A missing dependency inside an installed RPC is an operational failure.
  // Only an explicit missing-function result for this endpoint permits the legacy path.
  return Boolean(error && (error.code === "PGRST202" || error.code === "42883") &&
    /(?:^|\b)function (?:public\.)?p6one_finance_expense_draft\s*\(/iu.test(error.message));
}

export type ExpenseDraftScope = {organizationId: string; month: string};
export type ExpenseDraftLineInput = {
  id: string;
  expenseDate: string;
  nature: string;
  justification?: string | null;
  supplierName?: string | null;
  projectId?: string | null;
  netCents: number;
  vatCents: number;
};
export type ExpenseDraftLine = {
  id: string;
  organization_id: string;
  report_id: string;
  expense_date: string;
  nature: string;
  justification: string | null;
  supplier_name: string | null;
  project_id: string | null;
  client_name: string | null;
  billable_to_client: boolean;
  currency: string;
  receipt_status: string;
  amount_excluding_tax: number;
  vat_amount: number;
  amount_including_tax: number;
  amount_eur: number;
  is_compliant: boolean | null;
  updated_at: string;
  archived_at: null;
};
export type ExpenseDraftReport = {
  id: string;
  organization_id: string;
  employee_id: string;
  employee_name: string;
  employee_number: string | null;
  report_number: string;
  expense_month: string;
  project_id: string | null;
  client_name: string | null;
  billable_to_client: boolean;
  status: "draft";
  total_amount: number;
  reimbursable_amount: number;
  updated_at: string;
  archived_at: null;
};
export type ExpenseDraftSnapshot = ExpenseDraftScope & {
  canWrite: boolean;
  state: "empty" | "draft" | "read_only" | "unavailable";
  employeeId: string;
  employeeName?: string;
  report: ExpenseDraftReport | null;
  lines: ExpenseDraftLine[];
  auditId?: string;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("FINANCE_EXPENSE_DRAFT_UNCONFIRMED");
  return value as Record<string, unknown>;
}

function validId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function nullableText(value: unknown) {
  return value === null || typeof value === "string";
}

function validAmount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function assertions(scope: ExpenseDraftScope) {
  if (!validId(scope.organizationId) || !monthDate.test(scope.month)) throw new Error("FINANCE_EXPENSE_DRAFT_INPUT");
}

export function expenseDraftAmountCents(value: string) {
  const parsed = readDecimal(value.trim().replace(",", "."));
  if (!parsed || parsed.scale > 2 || parsed.coefficient < BigInt(0)) return null;
  const cents = parsed.coefficient * BigInt(10) ** BigInt(2 - parsed.scale);
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

export function expenseDraftReadArgs(scope: ExpenseDraftScope) {
  assertions(scope);
  return {p_tenant: scope.organizationId, p_month: scope.month, p_action: "get" as const};
}

export function expenseDraftSaveArgs(scope: ExpenseDraftScope, input: {
  commandId: string; expectedRevision: string | null; projectId: string | null; billable: boolean;
  items: readonly ExpenseDraftLineInput[];
}) {
  assertions(scope);
  if (!validId(input.commandId) || (input.expectedRevision !== null && !validTimestamp(input.expectedRevision)) ||
      (input.projectId !== null && !validId(input.projectId)) || (input.billable && input.projectId === null)) {
    throw new Error("FINANCE_EXPENSE_DRAFT_INPUT");
  }
  return {p_tenant: scope.organizationId, p_month: scope.month, p_action: "save" as const,
    p_command_id: input.commandId, p_expected_revision: input.expectedRevision, p_project: input.projectId,
    p_billable: input.billable, p_items: input.items};
}

export function readExpenseDraftSnapshot(value: unknown, scope: ExpenseDraftScope): ExpenseDraftSnapshot {
  const raw = record(value);
  if (raw.organizationId !== scope.organizationId || raw.month !== scope.month || typeof raw.canWrite !== "boolean" ||
      !validId(raw.employeeId) || (raw.employeeName !== undefined && typeof raw.employeeName !== "string") ||
      (raw.auditId !== undefined && (typeof raw.auditId !== "string" || !/^[1-9]\d{0,19}$/u.test(raw.auditId))) ||
      !Array.isArray(raw.lines) || typeof raw.state !== "string" ||
      !["empty", "draft", "read_only", "unavailable"].includes(raw.state) ||
      (raw.canWrite && (raw.state === "read_only" || raw.state === "unavailable"))) {
    throw new Error("FINANCE_EXPENSE_DRAFT_UNCONFIRMED");
  }
  if (raw.report === null) {
    if (raw.lines.length || (raw.state !== "empty" && raw.state !== "unavailable")) {
      throw new Error("FINANCE_EXPENSE_DRAFT_UNCONFIRMED");
    }
    return raw as ExpenseDraftSnapshot;
  }
  const header = record(raw.report);
  if ((raw.state !== "draft" && raw.state !== "read_only") || !validId(header.id) || !validTimestamp(header.updated_at) ||
      header.organization_id !== scope.organizationId || header.employee_id !== raw.employeeId ||
      header.expense_month !== scope.month || header.status !== "draft" || header.archived_at !== null ||
      typeof header.employee_name !== "string" || !nullableText(header.employee_number) || typeof header.report_number !== "string" ||
      (header.project_id !== null && !validId(header.project_id)) || !nullableText(header.client_name) ||
      typeof header.billable_to_client !== "boolean" || !validAmount(header.total_amount) || !validAmount(header.reimbursable_amount)) {
    throw new Error("FINANCE_EXPENSE_DRAFT_UNCONFIRMED");
  }
  const lineIds = new Set<string>();
  for (const value of raw.lines) {
    const item = record(value);
    if (!validId(item.id) || lineIds.has(item.id) || item.organization_id !== scope.organizationId ||
        item.report_id !== header.id || item.archived_at !== null || !validTimestamp(item.updated_at) ||
        typeof item.expense_date !== "string" || !item.expense_date.startsWith(scope.month.slice(0, 7) + "-") ||
        typeof item.nature !== "string" || !nullableText(item.justification) || !nullableText(item.supplier_name) ||
        (item.project_id !== null && !validId(item.project_id)) || !nullableText(item.client_name) ||
        typeof item.billable_to_client !== "boolean" || typeof item.currency !== "string" || typeof item.receipt_status !== "string" ||
        (item.is_compliant !== null && typeof item.is_compliant !== "boolean") ||
        ![item.amount_excluding_tax, item.vat_amount, item.amount_including_tax, item.amount_eur].every(validAmount)) {
      throw new Error("FINANCE_EXPENSE_DRAFT_UNCONFIRMED");
    }
    try {
      dateDay(item.expense_date);
    } catch {
      throw new Error("FINANCE_EXPENSE_DRAFT_UNCONFIRMED");
    }
    lineIds.add(item.id);
  }
  return raw as ExpenseDraftSnapshot;
}

export function expenseDraftReadbackConfirmed(saved: ExpenseDraftSnapshot, fresh: ExpenseDraftSnapshot) {
  if (!saved.auditId || fresh.auditId !== saved.auditId || saved.organizationId !== fresh.organizationId ||
      saved.month !== fresh.month || saved.employeeId !== fresh.employeeId || !saved.report || !fresh.report ||
      fresh.report.id !== saved.report.id || fresh.report.updated_at !== saved.report.updated_at ||
      fresh.report.total_amount !== saved.report.total_amount || fresh.report.project_id !== saved.report.project_id ||
      fresh.report.billable_to_client !== saved.report.billable_to_client || saved.lines.length !== fresh.lines.length) return false;
  const freshLines = new Map(fresh.lines.map(line => [line.id, line]));
  return saved.lines.every(line => {
    const current = freshLines.get(line.id);
    return current !== undefined && current.updated_at === line.updated_at &&
      current.expense_date === line.expense_date && current.nature === line.nature &&
      current.project_id === line.project_id && current.justification === line.justification &&
      current.supplier_name === line.supplier_name && current.amount_excluding_tax === line.amount_excluding_tax &&
      current.vat_amount === line.vat_amount && current.amount_including_tax === line.amount_including_tax;
  });
}
