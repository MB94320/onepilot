import { dateDay } from '../business/calendar.ts';
import { financePeriodEconomics, type FinancePeriod } from '../business/financePeriods.ts';
import { financeCollectionCurrencyCode } from './collectionCurrencyCoverage.ts';

type ProductionPeriod = {
  projectId: string;
  currency: string | null;
  period: FinancePeriod;
};
type ProductionProject = { id: string; startDate: string | null };
export type ProductionWindow = {
  kind: 'MTD' | 'YTD' | 'PTD';
  production: number | null;
  costs: number | null;
  currency: string | null;
  coverage: 'complete' | 'missing' | 'select_project' | 'dates_unavailable';
  periodCount: number;
  expectedPeriods: number | null;
};

function monthIndex(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  try { dateDay(value); } catch { return null; }
  return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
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
  return (['MTD', 'YTD', 'PTD'] as const).map(kind => {
    const baseline = { kind, production: null, costs: null, currency: null, periodCount: 0, expectedPeriods: null };
    if (kind === 'PTD' && !singleProject) return { ...baseline, coverage: 'select_project' };
    if (end === null || yearStart === null || !projectCount) return { ...baseline, coverage: 'missing' };
    const rows: ProductionPeriod[] = [];
    let expectedPeriods = 0;
    for (const project of projects) {
      const start = monthIndex(project.startDate);
      if (kind !== 'MTD' && start === null) return { ...baseline, coverage: 'dates_unavailable' };
      const first = kind === 'MTD' ? end : kind === 'YTD' ? Math.max(yearStart, start!) : start!;
      // Old or pathological project dates do not generate an unbounded loop.
      if (end - first > 1200) return { ...baseline, coverage: 'dates_unavailable' };
      for (let month = first; month <= end; month++) {
        if (start !== null && month < start) continue;
        expectedPeriods++;
        const matches = byProjectMonth.get(JSON.stringify([project.id, month]));
        if (matches?.length === 1) rows.push(matches[0]);
      }
    }
    const currencies = new Set(rows.map(row => financeCollectionCurrencyCode(row.currency)));
    const currency = currencies.size === 1 ? ([...currencies][0] ?? null) : null;
    const measures = rows.map(row => financePeriodEconomics(row.period));
    const complete = expectedPeriods > 0 && rows.length === expectedPeriods && currency !== null;
    const amount = (field: 'production'|'costs') => {
      if (!complete || measures.some(row => row[field] === null)) return null;
      const cents = measures.reduce((total, row) => total + Math.round(row[field]! * 100), 0);
      return Number.isSafeInteger(cents) ? cents / 100 : null;
    };
    const production = amount('production'), costs = amount('costs');
    return { kind, production, costs, currency, periodCount: rows.length, expectedPeriods,
      coverage: production !== null && costs !== null ? 'complete' : 'missing' };
  });
}
