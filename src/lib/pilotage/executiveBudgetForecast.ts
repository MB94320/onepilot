import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export type ExecutiveBudgetPeriod = {
  id?: unknown;
  period_start?: unknown;
  baseline_budget?: unknown;
  actual_cost?: unknown;
  forecast_to_complete?: unknown;
};

export type ExecutiveBudgetForecast = {
  state: 'complete' | 'empty' | 'partial';
  budget: number | null;
  actualCost: number | null;
  etc: number | null;
  eac: number | null;
  variance: number | null;
  source: {periodId: string; periodStart: string} | null;
};

const emptyForecast = (state: 'empty' | 'partial'): ExecutiveBudgetForecast => ({
  state,
  budget: null,
  actualCost: null,
  etc: null,
  eac: null,
  variance: null,
  source: null,
});

function validDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    dateDay(value);
    return value;
  } catch {
    return null;
  }
}

/**
 * Budget and EAC are snapshot measures: only one latest dated Finance period
 * can qualify a project. Missing measures, invalid dates and competing latest
 * rows remain partial instead of selecting an arbitrary value or inventing 0.
 */
export function executiveBudgetForecast(rows: readonly ExecutiveBudgetPeriod[]): ExecutiveBudgetForecast {
  if (!rows.length) return emptyForecast('empty');
  const dated = rows.map(row => ({row, date: validDate(row.period_start)}));
  if (dated.some(candidate => candidate.date === null)) return emptyForecast('partial');
  const latestDate = dated.reduce((latest, candidate) => candidate.date! > latest ? candidate.date! : latest, '');
  const latest = dated.filter(candidate => candidate.date === latestDate);
  if (latest.length !== 1) return emptyForecast('partial');

  const row = latest[0].row;
  // Stored zero is the database default and carries no evidence of an approved baseline.
  const storedBudget = p6MeasuredNumber(row.baseline_budget);
  const budget = storedBudget !== null && storedBudget > 0 ? storedBudget : null;
  const actualCost = p6MeasuredNumber(row.actual_cost);
  const etc = p6MeasuredNumber(row.forecast_to_complete);
  if (actualCost === null || etc === null || actualCost < 0 || etc < 0
    || typeof row.id !== 'string' || !row.id.trim()) return emptyForecast('partial');
  const eac = actualCost + etc;
  return {
    state: budget === null ? 'partial' : 'complete',
    budget,
    actualCost,
    etc,
    eac,
    variance: budget === null ? null : budget - eac,
    source: {periodId: row.id, periodStart: latestDate},
  };
}
