import {dateDay} from "../business/calendar.ts";
import {financeReceivable, type FinancePeriod} from "../business/financePeriods.ts";
import {p6MeasuredNumber} from "../p6-ui/formatters.ts";
import {financeReceivableReconciliation} from "./receivableReconciliation.ts";
import {financeCollectionCurrencyCode} from "./collectionCurrencyCoverage.ts";

export type FinanceClosureSourceRow = {
  id: string;
  projectId: string;
  projectCode: string;
  projectLabel: string;
  currency: string | null;
  period: FinancePeriod & {forecast_collection_date?: unknown};
  invoiceDate?: unknown;
};

function validDate(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    dateDay(value);
    return value;
  } catch {
    return null;
  }
}

function sourceKey(projectId: string, currency: string | null) {
  return projectId && currency ? JSON.stringify([projectId, currency]) : null;
}

/** An invoice reference on the project is a review lead. Recognition, settlement
 * and closing status require an allocation on the same commercial line. */
export function financeClosureReview(
  rows: readonly FinanceClosureSourceRow[],
  contextRows: readonly FinanceClosureSourceRow[],
) {
  const projectInvoices = new Map<string, Map<string, {rowId: string; reference: string; date: string; amount: number}>>();
  for (const row of contextRows) {
    const key = sourceKey(row.projectId, financeCollectionCurrencyCode(row.currency));
    const reference = typeof row.period.invoice_reference === "string" ? row.period.invoice_reference.trim() : "";
    const date = validDate(row.invoiceDate);
    const amount = p6MeasuredNumber(row.period.invoiced_amount);
    if (!key || !reference || !date || amount === null || amount <= 0) continue;
    const invoices = projectInvoices.get(key) ?? new Map();
    const referenceKey = JSON.stringify([reference.toLowerCase(), date.slice(0, 7)]);
    const existing = invoices.get(referenceKey);
    if (!existing || existing.date < date) invoices.set(referenceKey, {rowId: row.id, reference, date, amount});
    projectInvoices.set(key, invoices);
  }

  return rows.map(row => {
    const currency = financeCollectionCurrencyCode(row.currency);
    const key = sourceKey(row.projectId, currency);
    const period = validDate(row.period.period_start);
    const production = p6MeasuredNumber(row.period.production_amount);
    const invoiced = p6MeasuredNumber(row.period.invoiced_amount);
    const fae = p6MeasuredNumber(row.period.unbilled_revenue_amount);
    const pca = p6MeasuredNumber(row.period.pca_amount);
    const missingSources = ([
      ["project", row.projectId.trim() || null], ["period", period], ["currency", currency],
      ["production", production], ["invoiced", invoiced], ["fae", fae], ["pca", pca],
    ] as const).filter(([, value]) => value === null).map(([field]) => field);
    const status = missingSources.length ? "missing" : fae !== 0 || pca !== 0 ? "review" : "indicative";
    const candidates = key && period && fae !== null && fae > 0
      ? [...(projectInvoices.get(key)?.values() ?? [])]
        .filter(invoice => invoice.rowId !== row.id && invoice.date.slice(0, 7) !== period.slice(0, 7))
        .sort((left, right) => right.date.localeCompare(left.date))
      : [];

    return {id: row.id, projectCode: row.projectCode, projectLabel: row.projectLabel, currency, period,
      production, invoiced, fae, pca, status, missingSources, candidates} as const;
  });
}

type FinanceClosurePeriodCoverage = {
  id: string;
  period: string;
  kind: "year" | "month";
  total: number;
  missing: number;
  review: number;
  indicative: number;
};

/** Review the period rows in the selected scope without inferring an expected calendar. */
export function financeClosurePeriodCoverage(rows: ReturnType<typeof financeClosureReview>) {
  const periods = new Map<string, FinanceClosurePeriodCoverage>();
  let undated = 0;
  function record(period: string, kind: FinanceClosurePeriodCoverage["kind"], status: typeof rows[number]["status"]) {
    const existing = periods.get(period);
    const summary = existing ?? {id: period, period, kind, total: 0, missing: 0, review: 0, indicative: 0};
    summary.total++;
    summary[status]++;
    if (!existing) periods.set(period, summary);
  }
  for (const {period, status} of rows) {
    if (!period) {
      undated++;
      continue;
    }
    record(period.slice(0, 4), "year", status);
    record(period.slice(0, 7), "month", status);
  }
  const entries = [...periods.values()].sort((left, right) => {
    const byYear = right.period.slice(0, 4).localeCompare(left.period.slice(0, 4));
    if (byYear) return byYear;
    if (left.kind !== right.kind) return left.kind === "year" ? -1 : 1;
    return right.period.localeCompare(left.period);
  });
  return {entries, undated};
}

/** A dated collection expectation is a forecast of the recorded open balance.
 * The due date is displayed independently and is never substituted for it. */
export function financeExpectedReceipts(
  rows: readonly FinanceClosureSourceRow[],
  contextRows: readonly FinanceClosureSourceRow[] = rows,
) {
  const sources = rows.map(row => {
    const reference = typeof row.period.invoice_reference === "string" ? row.period.invoice_reference.trim() : "";
    return {row, reference, referenceKey: reference.toLowerCase()};
  });
  const referenceCounts = new Map<string, number>();
  // A date or project filter must not make a duplicate invoice look unique.
  for (const {period} of contextRows) {
    const referenceKey = typeof period.invoice_reference === "string" ? period.invoice_reference.trim().toLowerCase() : "";
    if (referenceKey) referenceCounts.set(referenceKey, (referenceCounts.get(referenceKey) ?? 0) + 1);
  }

  const scheduled = [];
  const dueWithoutForecast: {id: string; projectCode: string; reference: string; currency: string; amount: number; dueDate: string; expectedDate: null}[] = [];
  let unavailable = 0;
  let unscheduled = 0;
  for (const {row, reference, referenceKey} of sources) {
    const {outstanding, dueDate, terminalAttested} = financeReceivable(row.period);
    if (terminalAttested || outstanding === 0) continue;

    const currency = financeCollectionCurrencyCode(row.currency);
    const invoiceDate = validDate(row.invoiceDate);
    const expectedDate = validDate(row.period.forecast_collection_date);
    const reconciliation = financeReceivableReconciliation({
      invoiced: row.period.invoiced_amount,
      collected: row.period.collected_amount,
      outstandingAmount: row.period.outstanding_amount ?? row.period.outstanding,
    });
    if (!row.id || !row.projectId || !currency || !invoiceDate || !reference || referenceCounts.get(referenceKey) !== 1 ||
        outstanding === null || outstanding < 0 || reconciliation.state !== "complete" || terminalAttested === false ||
        expectedDate !== null && expectedDate < invoiceDate) {
      unavailable++;
      continue;
    }
    const receipt = {id: row.id, projectCode: row.projectCode, reference, currency, amount: outstanding};
    if (expectedDate === null) {
      unscheduled++;
      if (dueDate) dueWithoutForecast.push({...receipt, dueDate, expectedDate});
      continue;
    }
    scheduled.push({...receipt, dueDate, expectedDate});
  }
  scheduled.sort((left, right) => left.expectedDate.localeCompare(right.expectedDate) || left.reference.localeCompare(right.reference));
  return {scheduled, unavailable, unscheduled, dueWithoutForecast};
}

export const financeReceiptScenarioDelays = [0, 15, 30] as const;
export type FinanceReceiptScenarioDelay = typeof financeReceiptScenarioDelays[number];

export function financeReceiptDelayScenario(
  rows: ReturnType<typeof financeExpectedReceipts>["scheduled"],
  delayDays: FinanceReceiptScenarioDelay,
  asOf?: string,
) {
  if (delayDays === 0) return financeExpectedReceiptSchedule(rows, asOf);
  const shifted = [];
  for (const row of rows) {
    const expectedDate = new Date((dateDay(row.expectedDate) + delayDays) * 86400000).toISOString().slice(0, 10);
    if (!validDate(expectedDate)) return null;
    shifted.push({...row, expectedDate});
  }
  return financeExpectedReceiptSchedule(shifted, asOf);
}

/** Group only dated, reconciled forecast rows. Currency amounts never cross a
 * currency boundary and forecasts before the cut-off stay in their own month. */
export function financeExpectedReceiptSchedule(
  rows: ReturnType<typeof financeExpectedReceipts>["scheduled"],
  asOf?: string,
) {
  const cutoff = validDate(asOf);
  const monthly = new Map<string, {
    id: string; month: string; currency: string; count: number; reviewCount: number | null; totalCents: number | null;
  }>();
  for (const row of rows) {
    const month = row.expectedDate.slice(0, 7);
    const id = month + ":" + row.currency;
    const entry = monthly.get(id) ?? {id, month, currency: row.currency, count: 0,
      reviewCount: cutoff === null ? null : 0, totalCents: 0};
    entry.count++;
    if (cutoff !== null && entry.reviewCount !== null && row.expectedDate < cutoff) entry.reviewCount++;
    if (entry.totalCents !== null) {
      const rowCents = Math.round(row.amount * 100);
      const next = entry.totalCents + rowCents;
      entry.totalCents = Number.isSafeInteger(rowCents) && Number.isSafeInteger(next) ? next : null;
    }
    monthly.set(id, entry);
  }
  return [...monthly.values()].sort((left, right) => left.id.localeCompare(right.id))
    .map(({totalCents, ...entry}) => ({...entry, amount: totalCents === null ? null : totalCents / 100}));
}
