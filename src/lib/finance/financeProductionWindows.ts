import { dateDay } from '../business/calendar.ts';
import { financePeriodEconomics, type FinancePeriod } from '../business/financePeriods.ts';
import { p6MeasuredNumber } from '../p6-ui/formatters.ts';
import { financeCollectionCurrencyCode } from './collectionCurrencyCoverage.ts';

type ProductionPeriod = {
  projectId: string;
  currency: string | null;
  period: FinancePeriod & { baseline_budget?: unknown };
};
type ProductionProject = { id: string; startDate: string | null };
type ProductionSourceCoverage = Readonly<{
  absentPeriods: number;
  duplicatePeriods: number;
  missingCurrency: number;
  mixedCurrencies: boolean;
  amounts: Readonly<Record<'production' | 'costs' | 'purchases' | 'expenses', number>>;
}>;

export type ProductionWindow = {
  kind: 'MTD' | 'YTD' | 'PTD';
  production: number | null;
  costs: number | null;
  margin: number | null;
  marginRate: number | null;
  purchases: number | null;
  expenses: number | null;
  referenceBudget: number | null;
  budgetConsumptionRate: number | null;
  previousYear: {
    reference: string;
    production: number;
    costs: number;
    margin: number;
    marginRate: number | null;
  } | null;
  currency: string | null;
  coverage: 'complete' | 'missing' | 'select_project' | 'dates_unavailable';
  periodCount: number;
  expectedPeriods: number | null;
  sourceCoverage: ProductionSourceCoverage | null;
};

function monthIndex(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  try { dateDay(value); } catch { return null; }
  return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
}

function toSafeCents(value: number | null) {
  if (value === null) return null;
  const cents = Math.sign(value) * Math.round(Math.abs(value) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function sumCents(values: readonly (number | null)[]) {
  if (!values.length) return null;
  let cents = 0;
  for (const value of values) {
    const entry = toSafeCents(value);
    if (entry === null || !Number.isSafeInteger(cents + entry)) return null;
    cents += entry;
  }
  return cents / 100;
}

/** The source is monthly. A current month is usable only after its last day. */
export function financeProductionReferenceMonth(asOf: string, requested = '') {
  const current = monthIndex(asOf);
  if (current === null) return null;
  const month = Number(asOf.slice(5, 7));
  const year = Number(asOf.slice(0, 4));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const latestClosed = Number(asOf.slice(8)) === lastDay ? current : current - 1;
  const selected = requested ? monthIndex(requested + '-01') : latestClosed;
  return selected === null || selected > latestClosed ? null :
    `${Math.floor(selected / 12)}-${String(selected % 12 + 1).padStart(2, '0')}`;
}

export function financeProductionWindows(
  periods: readonly ProductionPeriod[], projects: readonly ProductionProject[], reference: string, projectId: string | null,
): ProductionWindow[] {
  const end = monthIndex(reference + '-01');
  const yearStart = monthIndex(reference.slice(0, 4) + '-01-01');
  const projectCount = new Set(projects.map(project => project.id)).size;
  const singleProject = projectId !== null && projectCount === 1 && projects[0]?.id === projectId;
  const byProjectMonth = new Map<string, ProductionPeriod[]>();
  for (const item of periods) {
    const month = monthIndex(item.period.period_start);
    if (month === null) continue;
    const key = JSON.stringify([item.projectId, month]);
    byProjectMonth.set(key, [...(byProjectMonth.get(key) ?? []), item]);
  }
  const uniqueProjects = [...new Map(projects.map(project => [project.id, project])).values()];
  function window(kind: ProductionWindow['kind'], end: number | null, yearStart: number | null): ProductionWindow {
    const baseline = {
      kind, production: null, costs: null, margin: null, marginRate: null, previousYear: null,
      purchases: null, expenses: null, referenceBudget: null, budgetConsumptionRate: null,
      currency: null, periodCount: 0, expectedPeriods: null, sourceCoverage: null,
    };
    if (kind === 'PTD' && !singleProject) return { ...baseline, coverage: projectId === null ? 'select_project' : 'missing' };
    if (end === null || yearStart === null || !projectCount) return { ...baseline, coverage: 'missing' };
    const rows: ProductionPeriod[] = [];
    const referenceRows: ProductionPeriod[] = [];
    let expectedPeriods = 0;
    let expectedReferencePeriods = 0;
    let duplicatePeriods = 0;
    for (const project of uniqueProjects) {
      const start = monthIndex(project.startDate);
      if (kind !== 'MTD' && start === null) return { ...baseline, coverage: 'dates_unavailable' };
      const first: number = start === null || kind === 'MTD' ? end : kind === 'YTD' ? Math.max(yearStart, start) : start;
      // Old or pathological project dates do not generate an unbounded loop.
      if (end - first > 1200) return { ...baseline, coverage: 'dates_unavailable' };
      for (let month: number = first; month <= end; month++) {
        if (start !== null && month < start) continue;
        expectedPeriods++;
        const matches = byProjectMonth.get(JSON.stringify([project.id, month]));
        if (month === end) expectedReferencePeriods++;
        if (matches && matches.length > 1) duplicatePeriods++;
        if (matches?.length === 1) {
          rows.push(matches[0]);
          if (month === end) referenceRows.push(matches[0]);
        }
      }
    }
    const currencies = new Set(rows.map(row => financeCollectionCurrencyCode(row.currency)));
    const currency = currencies.size === 1 ? ([...currencies][0] ?? null) : null;
    const measures = rows.map(row => financePeriodEconomics(row.period));
    const measured = {
      production: measures.map(row => row.production),
      costs: measures.map(row => row.costs),
      purchases: rows.map(row => p6MeasuredNumber(row.period.purchase_amount)),
      expenses: rows.map(row => p6MeasuredNumber(row.period.expense_amount)),
    };
    const complete = expectedPeriods > 0 && rows.length === expectedPeriods && currency !== null;
    const production = complete ? sumCents(measured.production) : null;
    const costs = complete ? sumCents(measured.costs) : null;
    const economics = financePeriodEconomics({ production_amount: production, actual_cost: costs });
    // The breakdown explains recorded costs. It is never added to the total.
    const purchases = complete ? sumCents(measured.purchases) : null;
    const expenses = complete ? sumCents(measured.expenses) : null;
    const providedCount = (amounts: readonly (number | null)[]) => amounts.filter(amount => toSafeCents(amount) !== null).length;
    const sourceCoverage = expectedPeriods > 0 ? {
      absentPeriods: expectedPeriods - rows.length - duplicatePeriods,
      duplicatePeriods,
      missingCurrency: rows.filter(row => financeCollectionCurrencyCode(row.currency) === null).length,
      mixedCurrencies: currencies.size - Number(currencies.has(null)) > 1,
      amounts: {
        production: providedCount(measured.production),
        costs: providedCount(measured.costs),
        purchases: providedCount(measured.purchases),
        expenses: providedCount(measured.expenses),
      },
    } : null;
    const referenceBudget = currency && expectedReferencePeriods > 0 && referenceRows.length === expectedReferencePeriods
      ? sumCents(referenceRows.map(row => {
        const budget = p6MeasuredNumber(row.period.baseline_budget);
        return budget !== null && budget > 0 ? budget : null;
      }))
      : null;
    const budgetConsumptionRate = kind === 'PTD' && referenceBudget !== null && referenceBudget > 0 && costs !== null
      ? costs / referenceBudget * 100
      : null;
    return { ...baseline, ...economics, purchases, expenses, referenceBudget, budgetConsumptionRate,
      currency, periodCount: rows.length, expectedPeriods, sourceCoverage,
      coverage: production !== null && costs !== null ? 'complete' : 'missing' };
  }

  return (['MTD', 'YTD', 'PTD'] as const).map(kind => {
    const current = window(kind, end, yearStart);
    if (kind === 'PTD' || end === null || yearStart === null || current.coverage !== 'complete') return current;

    // A cohort that started during the comparison window would change the denominator.
    const previous = window(kind, end - 12, yearStart - 12);
    if (previous.currency !== current.currency || previous.expectedPeriods !== current.expectedPeriods ||
        previous.production === null || previous.costs === null || previous.margin === null) return current;

    return { ...current, previousYear: {
      reference: `${Math.floor((end - 12) / 12)}-${reference.slice(5, 7)}`,
      production: previous.production, costs: previous.costs, margin: previous.margin, marginRate: previous.marginRate,
    } };
  });
}
