import { dateDay } from './calendar.ts';
import { p6MeasuredNumber } from '../p6-ui/formatters.ts';

export type ProjectPeriod = {
  project_id: string;
  period_start: string;
  period_end: string;
  planned_value: number | string | null;
  actual_cost: number | string | null;
  forecast_cost_amount: number | string | null;
};

function minor(value: unknown) {
  const number = p6MeasuredNumber(value);
  return number === null || number < 0 ? null : Math.round(number * 100);
}

const sum = (left: number | null, right: number | null) =>
  left === null || right === null ? null : left + right;
const major = (value: number | null) => value === null ? null : value / 100;

/** These rows are period amounts. Actuals are included only for periods started at the cut-off. */
export function periodCostCurve(periods: readonly ProjectPeriod[], asOf = new Date().toISOString().slice(0, 10)) {
  const cutOff = dateDay(asOf);
  const seen = new Set<string>();
  const grouped = new Map<string, { planned: number | null; actual: number | null; forecast: number | null; actualPeriods: number }>();

  for (const row of periods) {
    const key = row.project_id + '|' + row.period_start;
    if (seen.has(key)) throw Error('DUPLICATE_PROJECT_PERIOD');
    seen.add(key);
    const start = dateDay(row.period_start);
    if (dateDay(row.period_end) < start) throw Error('INVALID_PROJECT_PERIOD');
    const month = row.period_start.slice(0, 7);
    const totals = grouped.get(month) ?? { planned: 0, actual: 0, forecast: 0, actualPeriods: 0 };
    totals.planned = sum(totals.planned, minor(row.planned_value));
    totals.forecast = sum(totals.forecast, minor(row.forecast_cost_amount));
    if (start <= cutOff) {
      totals.actual = sum(totals.actual, minor(row.actual_cost));
      totals.actualPeriods++;
    }
    grouped.set(month, totals);
  }

  let planned: number | null = 0;
  let actual: number | null = 0;
  let forecast: number | null = 0;
  return [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([month, totals]) => {
    planned = sum(planned, totals.planned);
    forecast = sum(forecast, totals.forecast);
    actual = sum(actual, totals.actual);
    return { month, planned: major(planned), actual: totals.actualPeriods ? major(actual) : null, forecast: major(forecast) };
  });
}
