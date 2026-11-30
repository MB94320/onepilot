import {dateDay} from "../business/calendar.ts";
import type {FinancePeriod} from "../business/financePeriods.ts";
import {p6MeasuredNumber} from "../p6-ui/formatters.ts";
import {financeCollectionCurrencyCode} from "./collectionCurrencyCoverage.ts";

export type FinanceClosureSourceRow = {
  id: string;
  projectId: string;
  projectCode: string;
  projectLabel: string;
  currency: string | null;
  period: FinancePeriod;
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
    const status = !key || !period || [production, invoiced, fae, pca].includes(null)
      ? "missing" : fae !== 0 || pca !== 0 ? "review" : "indicative";
    const candidates = key && period && fae !== null && fae > 0
      ? [...(projectInvoices.get(key)?.values() ?? [])]
        .filter(invoice => invoice.rowId !== row.id && invoice.date.slice(0, 7) !== period.slice(0, 7))
        .sort((left, right) => right.date.localeCompare(left.date))
      : [];

    return {id: row.id, projectCode: row.projectCode, projectLabel: row.projectLabel, currency, period,
      production, invoiced, fae, pca, status, candidates} as const;
  });
}
